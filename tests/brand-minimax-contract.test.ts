import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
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
