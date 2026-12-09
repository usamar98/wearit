import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import sharp from "sharp";
import { campaignDeskSchema, deskGenerationEstimate, deskVideoDirection, deskVideoStudioFormat, type CampaignDeskChoices } from "../src/lib/brands/campaign-desk-options";
import { miniMaxStartingFrame } from "../src/lib/brands/minimax-frame";
import { findStudioQuote, generationRequest } from "../src/lib/brands/fal-contract";
import { memberStudioPricing, providerInput, studioQuotes, submissionIssue } from "../src/lib/brands/fal-registry";
import { matchesMiniMaxDuration, miniMaxComposeInput, miniMaxEndpoint, miniMaxShotInput, planMiniMaxAd } from "../src/lib/brands/minimax-ad";

const env = {
  FAL_KEY: "fixture", ENABLE_BRAND_GENERATION: "true", ENABLE_VIDEO_GENERATION: "true",
  FAL_PRICING_VERIFIED_AT: new Date().toISOString().slice(0, 10), BRAND_DAILY_GENERATION_USD: "6",
};
const input = {
  workspaceId: randomUUID(), productId: randomUUID(), requestKey: randomUUID(), sourceAssetId: randomUUID(),
  model: "video-minimax", adPrompt: "Turn to reveal the sleeve with a tracking camera.", durationSeconds: 17,
  rightsConfirmed: true, confirmCredits: 61, confirmUsd: 3.0434, confirmPremium: true, confirmVideo: true,
};

test("every 5–30s ad has one or two native takes and a bounded exact millisecond edit", () => {
  for (let seconds = 5; seconds <= 30; seconds++) {
    const plan = planMiniMaxAd(seconds);
    assert.equal(plan.shotSeconds.length, seconds <= 15 ? 1 : 2);
    assert.ok(plan.shotSeconds.every(n => n >= 5 && n <= 15));
    assert.equal(plan.shotSeconds.reduce((total, n) => total + n), seconds);
    assert.equal(plan.expectedMicros, 160_200 * seconds);
    assert.equal(plan.estimateMicros - plan.expectedMicros, 160_000 * plan.shotSeconds.length);
    const urls = plan.shotSeconds.map((_, i) => "https://fal.media/" + i + ".mp4");
    const { tracks } = miniMaxComposeInput(plan.shotSeconds, urls);
    assert.deepEqual(tracks.map(track => track.type), ["video", "audio"]);
    assert.deepEqual(tracks[0].keyframes, tracks[1].keyframes);
    const frames = tracks[0].keyframes;
    assert.deepEqual(frames.map(x => x.url), urls);
    assert.equal(frames[0].timestamp, 0);
    assert.equal(frames.at(-1)!.timestamp + frames.at(-1)!.duration, seconds * 1000);
  }
  for (const value of [4, 31, 10.5, Infinity, NaN]) assert.throws(() => planMiniMaxAd(value));
  assert.throws(() => miniMaxComposeInput([15, 15], ["one"]));
  assert.deepEqual(planMiniMaxAd(17).shotSeconds, [9, 8]);
});

test("MiniMax reserves the full duration-specific quote and applies existing spending and plan restrictions", () => {
  const quotes = studioQuotes(env);
  const q = findStudioQuote(quotes, "video-minimax", 17)!;
  assert.equal(q.estimatedUsd, 3.0434);
  assert.equal(q.credits, 61);
  assert.equal(findStudioQuote(quotes, "video-minimax", 5)?.estimatedUsd, .961);
  assert.equal(findStudioQuote(quotes, "video-minimax", 30)?.estimatedUsd, 5.126);
  assert.equal(findStudioQuote(quotes, "video-minimax"), undefined);
  const parsed = generationRequest.parse(input);
  assert.equal(submissionIssue(parsed, q), null);
  assert.match(submissionIssue({ ...parsed, durationSeconds: 30 }, q) || "", /price/);
  assert.match(submissionIssue({ ...parsed, confirmUsd: 2.7234 }, q) || "", /price/);
  assert.match(submissionIssue({ ...parsed, confirmPremium: false }, q) || "", /premium/);
  assert.match(submissionIssue({ ...parsed, confirmVideo: false }, q) || "", /confirm/);
  const lowBudget = studioQuotes({ ...env, BRAND_DAILY_GENERATION_USD: "3" });
  assert.equal(findStudioQuote(lowBudget, "video-minimax", 15)?.enabled, true);
  assert.equal(findStudioQuote(lowBudget, "video-minimax", 17)?.enabled, false);
  const wallet = memberStudioPricing(env, "editor", { plan: "pro", generation: 61, complimentary: false });
  assert.equal(findStudioQuote(wallet.quotes, "video-minimax", 17)?.enabled, true);
  assert.equal(findStudioQuote(wallet.quotes, "video-minimax", 30)?.enabled, false);
});

test("the H3 request keeps the source photograph and one merchant brief in both custom takes", () => {
  const parsed = generationRequest.parse(input);
  const imageUrl = "https://fal.media/garment.jpg";
  const first = providerInput(parsed, { name: "Wool jacket", category: "Outerwear" }, imageUrl);
  const last = miniMaxShotInput({ productName: "Wool jacket", imageUrl, adPrompt: input.adPrompt, index: 1, shotCount: 2, durationSeconds: 8 });
  assert.equal(miniMaxEndpoint, "minimax/h3-max/image-to-video");
  assert.equal(first.duration, 9);
  for (const shot of [first, last]) {
    assert.equal(shot.image_url, imageUrl);
    assert.equal(shot.resolution, "1080P");
    assert.equal(shot.prompt_expansion_mode, "quality");
    assert.equal(shot.enable_safety_checker, true);
    assert.ok(String(shot.prompt).includes(input.adPrompt));
    assert.ok(String(shot.prompt).includes("Wool jacket"));
  }
  assert.notEqual(first.prompt, last.prompt);
  assert.equal(last.duration, 8);
  for (const changes of [
    { model: "video-cinema" }, { durationSeconds: 4 }, { durationSeconds: 16.25 }, { durationSeconds: 31 },
    { durationSeconds: undefined }, { adPrompt: " " }, { adPrompt: "a".repeat(901) }, { sourceAssetId: undefined },
    { adPrompt: undefined }, { motionPrompt: "push" }, { modelAssetId: randomUUID() }, { filmDirection: "runway" },
    { endAssetId: randomUUID() }, { batch: { id: randomUUID(), productIds: [randomUUID(), randomUUID()] } },
  ]) assert.equal(generationRequest.safeParse({ ...input, ...changes }).success, false);
});

test("native H3 overshoot is allowed on intake and rejected in the final cut", () => {
  assert.equal(matchesMiniMaxDuration(15.7, 15, false), true);
  assert.equal(matchesMiniMaxDuration(15.7, 15, true), false);
  assert.equal(matchesMiniMaxDuration(29.98, 30, true), true);
  assert.equal(matchesMiniMaxDuration(27, 30, true), false);
  assert.equal(matchesMiniMaxDuration(undefined, 15, false), false);
});

test("desk video presets send distinct directions and retain the complete merchant brief", () => {
  const parsed = generationRequest.parse(input);
  const directions = new Set<string>();
  for (const format of ["creator", "runway", "editorial", "intro"] as const) {
    const desk: CampaignDeskChoices = {
      format, hook: "Open on a cuff.", location: "The fitting room.", prompt: parsed.adPrompt!,
      ratio: "9:16", duration: parsed.durationSeconds!,
    };
    const videoDirection = deskVideoDirection(desk)!;
    const body = providerInput({ ...parsed, videoDirection }, { name: "Jacket", category: "Outerwear" }, "starting-photo");
    const prompt = String(body.prompt);
    for (const value of [videoDirection, desk.hook, desk.location, desk.prompt]) assert.ok(prompt.includes(value));
    directions.add(videoDirection);
    if (format === "intro") assert.match(prompt, /spoken introduction/);
  }
  assert.equal(directions.size, 4);
});

test("campaign estimates match the model that runs and price each new asset once", () => {
  const quotes = studioQuotes(env);
  const desk: CampaignDeskChoices = { format: "showcase", ratio: "9:16", duration: 17, hook: "", location: "", prompt: "", motion: "Product detail reveal" };
  assert.deepEqual(deskGenerationEstimate(desk, quotes).map(step => step.quote?.credits), [61]);
  assert.deepEqual(deskGenerationEstimate({ ...desk, modelId: randomUUID() }, quotes).map(step => step.quote?.key), ["standard", "video-minimax"]);
  assert.deepEqual(deskGenerationEstimate({ ...desk, format: "image" }, quotes), []);
  assert.deepEqual(deskGenerationEstimate({ ...desk, format: "carousel" }, quotes), []);
  assert.deepEqual(deskGenerationEstimate({ ...desk, format: "photography", studioModel: true }, quotes).map(step => step.quote?.key), ["standard"]);
  assert.deepEqual(deskGenerationEstimate({ ...desk, format: "talking-creator" }, quotes).map(step => step.quote?.key), ["video-fashion-film-audio"]);
  assert.equal(deskVideoStudioFormat("talking-creator"), "product-intro");
  assert.equal(deskVideoStudioFormat("intro"), "minimax");
  assert.match(deskVideoDirection(desk)!, /visible seam/);
  assert.equal(campaignDeskSchema.safeParse({ ...desk, format: "unboxing" }).success, false);
  assert.equal(campaignDeskSchema.safeParse({ ...desk, motion: "unknown" }).success, false);
});

test("the talking creator uses native audio and keeps the requested opening hook and scene", () => {
  const desk: CampaignDeskChoices = { format: "talking-creator", ratio: "9:16", duration: 15, hook: "Open with a cuff detail.", location: "Daylight studio", prompt: "Focus on the red stitching." };
  const parsed = generationRequest.parse({ ...input, model: "video-fashion-film-audio", filmDirection: "product-intro", filmScript: "Watch this cuff.",
    durationSeconds: undefined, adPrompt: undefined });
  const payload = providerInput(parsed, { name: "Jacket", category: "Outerwear" }, "approved-photo", undefined, { desk });
  assert.equal(payload.generate_audio, true);
  assert.equal(payload.duration, "15");
  const shots = payload.multi_prompt as Array<{ prompt: string }>;
  for (const detail of [desk.location, desk.hook, desk.prompt, "Watch this cuff."]) assert.ok(shots[0].prompt.includes(detail));
});

test("both landscape and portrait desk frames fit the full approved photo into the chosen canvas", async () => {
  const source = await sharp({ create: { width: 100, height: 100, channels: 3, background: "#111111" } }).png().toBuffer();
  for (const [ratio, width, height] of [["9:16", 1080, 1920], ["16:9", 1920, 1080], ["1:1", 1080, 1080], ["4:5", 1080, 1350]] as const) {
    const frame = await miniMaxStartingFrame(source, ratio);
    assert.ok(frame.startsWith("data:image/jpeg;base64,"));
    const { data, info } = await sharp(Buffer.from(frame.split(",")[1], "base64")).raw().toBuffer({ resolveWithObject: true });
    assert.equal(info.width, width);
    assert.equal(info.height, height);
    assert.ok(data[(Math.floor(height / 2) * width + Math.floor(width / 2)) * info.channels] < 30);
    if (width !== height) assert.ok(data[0] > 200);
  }
});
