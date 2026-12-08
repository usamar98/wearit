import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import sharp from "sharp";
import {
  generationRequest,
  profileSchema,
  batchSchema,
  type GenerationInput,
} from "../src/lib/brands/fal-contract";
import {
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
    quotes.map((q) => q.credits),
    [1, 2, 1, 2, 5, 7, 1, 23, 2, 2, 1, 14, 6],
  );
  assert.equal(quotes.find((m) => m.key === "concept")?.enabled, false);
  assert.ok(
    studioQuotes({ ...allowed, ENABLE_VIDEO_GENERATION: "false" }, now)
      .filter((q) => q.mode === "video")
      .every((q) => !q.enabled),
  );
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
