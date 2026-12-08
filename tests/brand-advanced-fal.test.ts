import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { generationRequest, isAdvancedModel, type AdvancedModelKey } from "../src/lib/brands/fal-contract";
import { models, providerInput, studioQuotes, submissionIssue } from "../src/lib/brands/fal-registry";

const workspaceId = randomUUID();
const productId = randomUUID();
const sourceAssetId = randomUUID();
const requestKey = randomUUID();
const modelTraits = {
  name: "Winter collection cast", appearance: "Olive complexion and freckles",
  age: "41–60", bodyType: "Athletic", hair: "Short curly brown hair",
};
const testEnv = {
  FAL_KEY: "fixture", ENABLE_BRAND_GENERATION: "true", ENABLE_VIDEO_GENERATION: "true",
  FAL_PRICING_VERIFIED_AT: "2026-12-07", BRAND_DAILY_GENERATION_USD: "1.12",
};
const today = Date.parse("2026-12-08T00:00:00Z");
const quotes = studioQuotes(testEnv, today);
function request(model: AdvancedModelKey, fields: Record<string, unknown> = {}) {
  const quote = quotes.find((item) => item.key === model)!;
  return {
    workspaceId, requestKey, model, rightsConfirmed: true,
    confirmCredits: quote.credits, confirmUsd: quote.estimatedUsd,
    confirmPremium: quote.premium, confirmVideo: quote.mode === "video", ...fields,
  };
}

test("quotes disclose an insufficient daily spend cap before sending a paid request", () => {
  assert.equal(quotes.find((item) => item.key === "talking-ad")?.enabled, true);
  for (const cap of [undefined, "1.119", "0", "bad-value"]) {
    const limited = studioQuotes({ ...testEnv, BRAND_DAILY_GENERATION_USD: cap }, today);
    assert.match(limited.find((item) => item.key === "talking-ad")?.reason || "", /daily generation spend limit/);
  }
});

test("a cast portrait uses adult attributes without a product, original photo or campaign", () => {
  const body = request("brand-model", { modelTraits });
  const input = generationRequest.parse(body);
  const payload = providerInput(input, null);
  assert.equal(models[input.model].endpoint, "fal-ai/nano-banana-2");
  assert.equal(payload.image_urls, undefined);
  assert.equal(payload.resolution, "1K");
  assert.equal(payload.num_images, 1);
  assert.equal(payload.enable_web_search, false);
  for (const trait of [modelTraits.appearance, modelTraits.age, modelTraits.hair, modelTraits.bodyType])
    assert.ok(String(payload.prompt).includes(trait));
  assert.ok(!String(payload.prompt).includes(modelTraits.name));
  for (const extra of [{ productId }, { sourceAssetId }, { campaignId: randomUUID() },
    { modelAssetId: randomUUID() }, { modelTraits: undefined }, { modelTraits: { ...modelTraits, age: "12" } }])
    assert.ok(!generationRequest.safeParse({ ...body, ...extra }).success);
});

test("talking ads retain the submitted line, enable native sound, and cap the vertical clip at ten seconds", () => {
  const script = 'Meet our "Harbor" knit. It’s made for crisp mornings.';
  const body = request("talking-ad", { productId, sourceAssetId, script });
  const input = generationRequest.parse(body);
  const payload = providerInput(input, null, "approved-still");
  assert.deepEqual(payload.image_urls, ["approved-still"]);
  assert.match(String(payload.prompt), /@Image1/);
  assert.ok(String(payload.prompt).includes(JSON.stringify(script)));
  assert.equal(payload.generate_audio, true);
  assert.equal(payload.enable_safety_checker, true);
  assert.equal(payload.duration, "10");
  assert.equal(payload.aspect_ratio, "9:16");
  const quote = quotes.find((item) => item.key === "talking-ad")!;
  assert.equal(quote.estimatedUsd, 1.12);
  assert.equal(submissionIssue(input, quote), null);
  for (const extra of [{ confirmVideo: false }, { confirmPremium: false }, { confirmUsd: 0.1 }])
    assert.ok(submissionIssue({ ...input, ...extra }, quote));
  for (const extra of [{ script: undefined }, { script: "  " }, { script: "word ".repeat(25) },
    { sourceAssetId: undefined }, { productId: undefined }, { generate_audio: false }])
    assert.ok(!generationRequest.safeParse({ ...body, ...extra }).success);
});

test("outfit styling requires two to four different products and preserves all source photos in order", () => {
  const outfitProductIds = [randomUUID(), randomUUID(), randomUUID()];
  const body = request("outfit", { productId, outfitProductIds });
  const input = generationRequest.parse({ ...body, modelAssetId: randomUUID() });
  const garmentUrls = ["trousers", "jacket", "shoes"];
  const payload = providerInput(input, null, "shirt", "model", null, { garmentUrls });
  assert.deepEqual(payload.image_urls, ["shirt", ...garmentUrls, "model"]);
  assert.match(String(payload.prompt), /first 4 reference photographs/);
  assert.equal(payload.num_images, 1);
  assert.equal(payload.resolution, "1K");
  assert.throws(() => providerInput(input, null, "shirt", "model", null, { garmentUrls: ["trousers"] }));
  assert.throws(() => providerInput(input, null, "shirt", undefined, null, { garmentUrls }));
  assert.deepEqual(providerInput(generationRequest.parse(body), null, "shirt", undefined, null, { garmentUrls }).image_urls,
    ["shirt", ...garmentUrls]);
  for (const ids of [[], [productId], [outfitProductIds[0], outfitProductIds[0]], [...outfitProductIds, randomUUID()]])
    assert.ok(!generationRequest.safeParse({ ...body, outfitProductIds: ids }).success);
});

test("reframing, motion transfer and 4K upscale pass each endpoint its specific file types and controls", () => {
  const reframe = request("reframe", { productId, sourceAssetId, ratio: "9:16" });
  const input = generationRequest.parse(reframe);
  assert.deepEqual(providerInput(input, null, "approved-still"),
    { image_url: "approved-still", aspect_ratio: "9:16", output_format: "jpeg" });
  assert.equal(submissionIssue(input, quotes.find((item) => item.key === "reframe")!), null);
  assert.ok(!generationRequest.safeParse({ ...reframe, ratio: "4:5" }).success);
  const motion = generationRequest.parse(request("motion-transfer", { productId, sourceAssetId, motionAssetId: randomUUID() }));
  const transfer = providerInput(motion, null, "approved-still", undefined, null, { motionUrl: "private-movement" });
  assert.equal(transfer.image_url, "approved-still");
  assert.equal(transfer.video_url, "private-movement");
  assert.equal(transfer.character_orientation, "image");
  assert.equal(transfer.keep_original_sound, false);
  assert.throws(() => providerInput(motion, null, "approved-still"));
  const upscale = generationRequest.parse(request("video-upscale", { productId, sourceAssetId }));
  const payload = providerInput(upscale, null, "approved-clip");
  assert.equal(payload.video_url, "approved-clip");
  assert.equal(payload.target_resolution, "4k");
  assert.equal(payload.target_fps, 30);
  assert.equal(payload.enhancement_tier, "standard");
  assert.equal(payload.scale_ratio, undefined);
  assert.throws(() => providerInput(upscale, null));
  assert.ok(submissionIssue(upscale, quotes.find((item) => item.key === "motion-transfer")!));
});

test("advanced inputs reject cross-tool fields, freeform URLs and batch overrides at the API boundary", () => {
  const body = request("video-upscale", { productId, sourceAssetId });
  for (const extra of [{ motionAssetId: randomUUID() }, { motionUrl: "https://example.com/media" },
    { script: "hello" }, { modelTraits }, { outfitProductIds: [randomUUID()] },
    { batch: { id: randomUUID(), productIds: [productId, randomUUID()] } }, { modelAssetId: randomUUID() }])
    assert.ok(!generationRequest.safeParse({ ...body, ...extra }).success);
  assert.ok(!generationRequest.safeParse({ ...body, model: "standard", modelTraits }).success);
  assert.ok(!generationRequest.safeParse({ ...body, model: "standard", productId: undefined }).success);
  assert.equal(isAdvancedModel(undefined), false);
  assert.equal(isAdvancedModel("advanced"), false);
  assert.equal(isAdvancedModel("brand-model"), true);
});
