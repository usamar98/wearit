import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import { getMotionPreset, motionLibrary, motionRecommendation } from "../src/lib/brands/motion-presets";
import sharp from "sharp";
import {
  generationRequest,
  profileSchema,
  batchSchema,
  type GenerationInput,
} from "../src/lib/brands/fal-contract";
import {
  memberStudioPricing,
  models,
  providerInput,
  studioQuotes,
  submissionIssue,
} from "../src/lib/brands/fal-registry";
import {
  acceptedId,
  FalSubmissionDenied,
  importFalMedia,
  outputLocation,
  queueClient,
  singleSubmissionFetch,
} from "../src/lib/brands/fal-transport";

const now = Date.parse("2026-12-07T12:00:00Z");
const allowed = {
  ENABLE_BRAND_GENERATION: "true",
  ENABLE_VIDEO_GENERATION: "true",
  FAL_PRICING_VERIFIED_AT: "2026-12-07",
  FAL_KEY: "offline-fixture",
};
const request = (overrides: Partial<GenerationInput> = {}) =>
  generationRequest.parse({
    workspaceId: randomUUID(),
    productId: randomUUID(),
    requestKey: randomUUID(),
    model: "standard",
    rightsConfirmed: true,
    confirmCredits: 1,
    confirmUsd: 0.0398,
    ...overrides,
  });
const product = { name: "Wool coat", category: "Outerwear" };
const img = "https://v3b.fal.media/files/fixture/image.jpg";
const video = "https://fal.media/files/fixture/video.mp4";
const mockResponse = (body: unknown) =>
  Response.json(body, { headers: { "x-fal-request-id": "fixture-job-123" } });

test("a campaign desk photo uses the reference model, campaign location, full direction and requested framing", () => {
  const desk = { format: "creator", ratio: "9:16", duration: 12, prompt: "Keep the embroidery visible.", hook: "Lead with the sleeve.", location: "A boutique dressing room." } as const;
  const body = providerInput(request({ ratio: desk.ratio, style: "On-model" }), product, "approved-product", "authorized-model", { desk });
  assert.deepEqual(body.image_urls, ["approved-product", "authorized-model"]);
  assert.equal(body.aspect_ratio, "9:16");
  for (const value of ["Creator try-on", desk.location, desk.hook, desk.prompt]) assert.ok(String(body.prompt).includes(value));
  assert.doesNotMatch(String(body.prompt), /Warm ivory seamless/);
});

test("fashion motion presets have local framing examples and send an editable direction to the quoted model", () => {
  assert.equal(new Set(motionLibrary.map(item => item.name)).size, 19);
  for (const preset of motionLibrary) {
    assert.ok(existsSync("public" + preset.thumbnail));
    const recommendation = motionRecommendation(preset.name);
    const body = providerInput(request({ model: recommendation.model, motion: preset.name }), product, img);
    assert.equal(body.duration, "5");
    assert.ok(String(body.prompt).includes(preset.prompt));
  }
  const motionPrompt = "Hold on the approved jacket collar.";
  const custom = providerInput(request({ model: "video-pro", motion: "Runway walk", motionPrompt }), product, img);
  assert.ok(String(custom.prompt).includes(motionPrompt));
  assert.ok(!String(custom.prompt).includes(getMotionPreset("Runway walk").prompt));
  assert.throws(() => request({ model: "standard", motionPrompt }));
  const sourceAssetId = randomUUID(), endAssetId = randomUUID();
  assert.throws(() => request({ model: "video-standard", endAssetId }));
  assert.throws(() => request({ model: "video-pro", sourceAssetId, endAssetId: sourceAssetId }));
  const paired = providerInput(request({ model: "video-pro", sourceAssetId, endAssetId }), product, img, undefined, undefined, { endFrameUrl: "https://local.test/signed-end" });
  assert.equal(paired.tail_image_url, "https://local.test/signed-end");
  assert.equal(paired.duration, "5");
});

test("registry rejects missing switches, stale price checks and invalid credit allowances", () => {
  assert.ok(studioQuotes({}, now).every((model) => !model.enabled));
  for (const env of [
    { FAL_PRICING_VERIFIED_AT: "2026-10-01" },
    { FAL_PRICING_VERIFIED_AT: "2026-12-08" },
    { FAL_PRICING_VERIFIED_AT: "2026-02-31" },
    { BRAND_GENERATION_CREDIT_USD: "Infinity" },
    { BRAND_GENERATION_CREDIT_USD: "0.06" },
    { NODE_ENV: "test" },
  ]) {
    assert.ok(
      studioQuotes({ ...allowed, ...env }, now).every(
        (model) => !model.enabled,
      ),
    );
  }
  const quotes = studioQuotes(allowed, now);
  assert.deepEqual(
    quotes.filter(q => q.durationSeconds === undefined).map(q => q.credits),
    [1, 2, 3, 1, 2, 5, 7, 12, 34, 51, 1, 23, 2, 2, 1, 14, 6, 1, 3, 2, 3, 4, 17, 17],
  );
  assert.equal(quotes.find((m) => m.key === "concept")?.enabled, false);
  assert.ok(
    studioQuotes({ ...allowed, ENABLE_VIDEO_GENERATION: "false" }, now)
      .filter((q) => q.mode === "video")
      .every((q) => !q.enabled),
  );
});

test("campaign quotes distinguish provider setup from billing and keep complimentary access behind the same gates", () => {
  const env = { ...allowed, FAL_PRICING_VERIFIED_AT: new Date().toISOString().slice(0, 10) };
  const complimentary = { plan: "max", complimentary: true, generation: 0 } as const;
  const standard = (overrides: Record<string, string>) =>
    memberStudioPricing({ ...env, ...overrides }, "owner", complimentary).quotes.find(q => q.key === "standard")!;
  const off = standard({ ENABLE_BRAND_GENERATION: "false" });
  const disconnected = standard({ FAL_KEY: "  " });
  assert.match(off.reason ?? "", /turned off/);
  assert.match(disconnected.reason ?? "", /provider has not been connected/);
  for (const q of [off, disconnected, standard({ BRAND_PROVIDER_PAUSED: "true" }), standard({ BRAND_DAILY_GENERATION_USD: "0" })]) {
    assert.equal(q.enabled, false);
    assert.ok(!q.billingRequired);
  }
  assert.equal(standard({}).enabled, true);
  const videoOff = memberStudioPricing({ ...env, ENABLE_VIDEO_GENERATION: "false" }, "owner", complimentary)
    .quotes.find(q => q.key === "video-standard")!;
  assert.equal(videoOff.enabled, false);
  assert.ok(!videoOff.billingRequired);
  for (const plan of [null, "pro"] as const) {
    const result = memberStudioPricing(env, "owner", { plan, complimentary: false, generation: 0 });
    assert.equal(result.quotes.find(q => q.key === "standard")?.billingRequired, true);
  }
  const viewer = memberStudioPricing(env, "viewer", { plan: null, complimentary: false, generation: 0 });
  assert.ok(viewer.quotes.every(q => !q.billingRequired && !q.enabled));
});

test("professional films reserve the full 15 seconds and bind native audio to its own confirmed quote", () => {
  const quotes = studioQuotes({ ...allowed, BRAND_DAILY_GENERATION_USD: "3" }, now);
  const script = "this is our wool coat. take a closer look.";
  for (const direction of ["runway", "editorial", "product-intro"] as const) {
    const speech = direction === "product-intro";
    const model = speech ? "video-fashion-film-audio" : "video-fashion-film";
    const quote = quotes.find(item => item.key === model)!;
    assert.equal(quote.estimatedUsd, speech ? 2.52 : 1.68);
    assert.equal(quote.credits, speech ? 51 : 34);
    assert.equal(quote.enabled, true);
    assert.equal(quote.minimumPlan, "pro");
    assert.equal(models[model].endpoint, "fal-ai/kling-video/v3/pro/image-to-video");
    const input = request({
      model, filmDirection: direction, filmScript: speech ? script : undefined,
      confirmVideo: true, confirmPremium: true, confirmUsd: quote.estimatedUsd,
      confirmCredits: quote.credits!, sourceAssetId: randomUUID(),
    });
    assert.equal(submissionIssue(input, quote), null);
    for (const changed of [{ confirmUsd: 0.56 }, { confirmPremium: false }, { confirmVideo: false }]) {
      assert.ok(submissionIssue({ ...input, ...changed }, quote));
    }
    const body = providerInput(input, product, "approved-photo");
    assert.equal(body.start_image_url, "approved-photo");
    assert.equal(body.duration, "15");
    assert.equal(body.generate_audio, speech);
    assert.equal(body.shot_type, "customize");
    assert.equal(body.prompt, undefined);
    assert.equal(body.aspect_ratio, undefined);
    const shots = body.multi_prompt as { duration: string; prompt: string }[];
    assert.equal(shots.length, 3);
    assert.equal(shots.reduce((total, shot) => total + Number(shot.duration), 0), 15);
    assert.equal(shots.filter(shot => shot.prompt.includes(script)).length, speech ? 1 : 0);
    assert.throws(() => request({ ...input, sourceAssetId: undefined }));
    assert.throws(() => request({ ...input, model: speech ? "video-fashion-film" : "video-fashion-film-audio" }));
    assert.throws(() => request({ ...input, model: "video-cinema" }));
    assert.throws(() => request({ ...input, filmDirection: undefined }));
    assert.throws(() => request({ ...input, motionPrompt: "a different camera direction" }));
    assert.throws(() => request({ ...input, filmScript: speech ? undefined : script }));
  }
  const capped = studioQuotes({ ...allowed, BRAND_DAILY_GENERATION_USD: "2" }, now);
  assert.equal(capped.find(item => item.key === "video-fashion-film")?.enabled, true);
  assert.equal(capped.find(item => item.key === "video-fashion-film-audio")?.enabled, false);
});

test("server compares exact quote, requires distinct premium/video consent and bounds output count", () => {
  const quote = studioQuotes(allowed, now).find((q) => q.key === "video-pro")!;
  const input = request({
    model: "video-pro",
    sourceAssetId: randomUUID(),
    confirmUsd: 0.35,
    confirmCredits: 7,
    confirmPremium: true,
    confirmVideo: true,
  });
  assert.equal(submissionIssue(input, quote), null);
  for (const changed of [
    { confirmUsd: 0.21 },
    { confirmCredits: 1 },
    { confirmVideo: false },
    { confirmPremium: false },
    { sourceAssetId: undefined },
  ]) {
    assert.ok(submissionIssue({ ...input, ...changed }, quote));
  }
  for (const bad of [
    { quantity: 2 },
    { rightsConfirmed: false },
    { sourceURL: "https://example.org/x" },
    { model: "unknown" },
  ]) {
    assert.equal(
      generationRequest.safeParse({ ...input, ...bad }).success,
      false,
    );
  }
  assert.throws(() => acceptedId("../../wrong"));
});

test("photography, both try-ons and Kling use their own validated input contracts", () => {
  const standard = providerInput(request(), product, "merchant-photo");
  assert.deepEqual(standard.image_urls, ["merchant-photo"]);
  assert.equal(standard.num_images, 1);
  assert.equal(standard.limit_generations, true);
  assert.equal(standard.resolution, undefined);
  const advanced = providerInput(
    request({ model: "advanced" }),
    product,
    "coat",
    "person",
  );
  assert.equal(advanced.resolution, "1K");
  assert.equal(advanced.enable_web_search, false);
  assert.deepEqual(advanced.image_urls, ["coat", "person"]);
  assert.deepEqual(
    providerInput(request({ model: "tryon" }), product, "coat", "person"),
    {
      person_image_url: "person",
      clothing_image_url: "coat",
      preserve_pose: true,
    },
  );
  const transfer = providerInput(
    request({ model: "garment-transfer" }),
    product,
    "coat",
    "person",
  );
  assert.equal(transfer.garment_image, "coat");
  assert.equal(transfer.model_image, "person");
  assert.equal(transfer.num_samples, 1);
  assert.equal(transfer.mode, "quality");
  assert.throws(() =>
    providerInput(request({ model: "tryon" }), product, "coat"),
  );
  const film = providerInput(
    request({ model: "video-standard" }),
    product,
    "still",
  );
  assert.equal(film.image_url, "still");
  assert.equal(film.duration, "5");
  assert.equal(film.image_urls, undefined);
});

test("editorial photography and Kling 3 use the quoted premium settings and require explicit consent", () => {
  const quotes = studioQuotes(allowed, now);
  for (const [key, usd, credits] of [["editorial", 0.15, 3], ["video-cinema", 0.56, 12]] as const) {
    const quote = quotes.find(q => q.key === key)!;
    const input = request({ model: key, confirmUsd: usd, confirmCredits: credits,
      sourceAssetId: key === "video-cinema" ? randomUUID() : undefined, confirmVideo: key === "video-cinema" });
    assert.equal(quote.minimumPlan, "pro");
    assert.equal(quote.estimatedUsd, usd);
    assert.equal(quote.credits, credits);
    assert.ok(submissionIssue(input, quote));
    assert.equal(submissionIssue({ ...input, confirmPremium: true }, quote), null);
    assert.ok(submissionIssue({ ...input, confirmPremium: true, confirmUsd: 0.08 }, quote));
  }
  const still = providerInput(request({ model: "editorial", ratio: "16:9" }), product, "coat", "talent");
  assert.deepEqual(still.image_urls, ["coat", "talent"]);
  assert.equal(still.aspect_ratio, "16:9");
  assert.equal(still.resolution, "2K");
  assert.equal(still.num_images, 1);
  assert.equal(still.limit_generations, true);
  assert.equal(still.enable_web_search, false);
  const film = providerInput(request({ model: "video-cinema" }), product, "approved-frame");
  assert.equal(film.start_image_url, "approved-frame");
  assert.equal(film.image_url, undefined);
  assert.equal(film.generate_audio, false);
  assert.equal(film.duration, "5");
});

test("photography and motion carry the actual product and campaign through to the provider", () => {
  const garment = { ...product, colors: "Forest green", materials: "Wool blend", details: "Four horn buttons" };
  const brief = { platform: "Instagram", objective: "Product sales", direction: "Quiet autumn streets" } as const;
  const closeup = providerInput(request({ style: "Product close-up" }), garment, "coat", undefined, brief);
  const hero = providerInput(request({ style: "Website hero" }), garment, "coat");
  const film = providerInput(request({ model: "video-standard", motion: "Product detail reveal" }), garment, "approved", undefined, brief);
  for (const prompt of [String(closeup.prompt), String(film.prompt)]) {
    for (const detail of [...Object.values(brief), garment.colors, garment.materials, garment.details]) {
      assert.ok(prompt.includes(detail));
    }
    assert.match(prompt, /source of truth/);
  }
  assert.match(String(closeup.prompt), /construction detail/);
  assert.match(String(hero.prompt), /clean space/);
  assert.match(String(film.prompt), /same detail in focus/);
});

test("batches require two or three distinct products and separate item confirmation", () => {
  const ids = [randomUUID(), randomUUID(), randomUUID()];
  const batch = { id: randomUUID(), productIds: ids };
  assert.equal(batchSchema.safeParse(batch).success, true);
  for (const productIds of [
    [ids[0]],
    [ids[0], ids[0]],
    [...ids, randomUUID()],
  ]) {
    assert.equal(
      batchSchema.safeParse({ ...batch, productIds }).success,
      false,
    );
  }
  const quote = studioQuotes(allowed, now)[0];
  const input = request({ batch, productId: ids[0] });
  assert.match(submissionIssue(input, quote) || "", /batch/);
  assert.equal(submissionIssue({ ...input, confirmBatch: true }, quote), null);
  assert.equal(
    profileSchema.safeParse({
      name: "Lookbook model",
      style: input.style,
      background: input.background,
      lighting: input.lighting,
      composition: input.composition,
      ratio: input.ratio,
    }).success,
    true,
  );
});

test("official SDK can submit, retrieve status and retrieve a result using only a recorded fixture ID", async () => {
  const calls: { method: string; url: string }[] = [];
  const queue = queueClient("fixture-key", async (url, init) => {
    calls.push({
      method: String(init?.method).toUpperCase(),
      url: String(url),
    });
    if (calls.length === 1)
      return mockResponse({
        status: "IN_QUEUE",
        request_id: "fixture-job-123",
      });
    if (calls.length === 2)
      return mockResponse({
        status: "COMPLETED",
        request_id: "fixture-job-123",
      });
    return mockResponse({ images: [{ url: img }] });
  });
  const endpoint = models.standard.endpoint;
  const submitted = await queue.submit(endpoint, {
    input: providerInput(request(), product, "https://merchant.example/image"),
  });
  const requestId = acceptedId(submitted.request_id);
  assert.equal(
    (await queue.status(endpoint, { requestId })).status,
    "COMPLETED",
  );
  const result = await queue.result(endpoint, { requestId });
  assert.equal(outputLocation(result.data, false).href, img);
  assert.deepEqual(
    calls.map((c) => c.method),
    ["POST", "GET", "GET"],
  );
  assert.ok(calls[0].url.includes(endpoint));
  assert.ok(calls[1].url.includes(requestId + "/status"));
  assert.ok(calls[2].url.endsWith(requestId));
});

test("lost submit acknowledgements cannot replay a paid POST, and a rejected credential is distinguishable", async () => {
  let calls = 0;
  const transport = singleSubmissionFetch(async () => {
    calls++;
    throw new Error("Response lost");
  });
  await assert.rejects(
    transport("https://queue.fal.run/fixture", { method: "POST" }),
    /Response lost/,
  );
  await assert.rejects(
    transport("https://queue.fal.run/fixture", { method: "post" }),
    /already used/,
  );
  assert.equal(calls, 1);
  const denied = queueClient(
    "fixture",
    async () => new Response(null, { status: 401 }),
  );
  await assert.rejects(
    denied.submit(models.standard.endpoint, { input: {} }),
    FalSubmissionDenied,
  );
});

test("remote import bounds bytes and permits a single valid file from the expected hosts", async () => {
  for (const url of [
    "http://fal.media/x",
    "https://fal.media.example.org/a",
    "https://fal.media@127.0.0.1/a",
    "https://a.fal.media:8000/a",
    "data:image/png;base64,AAAA",
  ]) {
    assert.throws(() => outputLocation({ images: [{ url }] }, false));
  }
  assert.throws(() =>
    outputLocation({ images: [{ url: img }, { url: img }] }, false),
  );
  const sample = await sharp({
    create: { width: 3, height: 2, channels: 3, background: "#f0f0e1" },
  })
    .png()
    .toBuffer();
  const imported = await importFalMedia(
    { images: [{ url: img }] },
    false,
    async (url, init) => {
      assert.equal(String(url), img);
      assert.equal(init?.redirect, "error");
      return new Response(new Uint8Array(sample));
    },
  );
  assert.equal(imported.mime, "image/jpeg");
  assert.equal((await sharp(imported.bytes).metadata()).format, "jpeg");
  await assert.rejects(
    importFalMedia(
      { video: { url: video } },
      true,
      async () => new Response("not a movie"),
    ),
  );
  await assert.rejects(
    importFalMedia(
      { images: [{ url: img }] },
      false,
      async () =>
        new Response("bad", { headers: { "Content-Length": "90000000" } }),
    ),
  );
  await assert.rejects(
    importFalMedia(
      { images: [{ url: img }] },
      false,
      async () => new Response("<svg><script/></svg>"),
    ),
  );
});
