import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { generationRequest } from "../src/lib/brands/fal-contract";
import { providerInput } from "../src/lib/brands/fal-registry";
import {
  cast,
  locations,
  defaultDirectorBrief,
  directorBriefSchema,
  directorMotion,
  directorVideoFields,
  matchesDirectorPreview,
} from "../src/lib/brands/fashion-director";
import { existsSync } from "node:fs";

const product = { name: "Emerald dress", category: "Dress" };
const request = {
  workspaceId: randomUUID(),
  campaignId: randomUUID(),
  productId: randomUUID(),
  requestKey: randomUUID(),
  model: "standard",
  director: defaultDirectorBrief,
  rightsConfirmed: true,
  confirmCredits: 1,
  confirmUsd: 0.0398,
  ratio: "9:16",
};

test("Director presets have studio assets and no client-supplied remote reference is accepted", () => {
  for (const preset of [...cast, ...locations])
    assert.ok(existsSync("public" + preset.image));
  for (const fields of [
    { model: "https://example.org/portrait.jpg" },
    { location: "../../unauthorized" },
    { location: "custom" },
    { place: "ignored" },
    { shot: "custom", prompt: " " },
    { prompt: "a".repeat(301) },
    { seconds: 35 },
    { ratio: "4:5" },
  ])
    assert.equal(
      directorBriefSchema.safeParse({ ...defaultDirectorBrief, ...fields })
        .success,
      false,
    );
  for (const model of [
    "advanced",
    "editorial",
    "banana-3",
    "banana-3-2k",
    "banana-3-4k",
  ]) {
    const parsed = generationRequest.parse({ ...request, model });
    const body = providerInput(parsed, product, "garment");
    assert.equal((body.image_urls as string[])[0], "garment");
  }
  for (const extra of [
    { model: "video-standard" },
    { model: "tryon" },
    { sourceAssetId: randomUUID() },
    { campaignId: undefined },
    { modelAssetId: randomUUID() },
    { ratio: "16:9" },
  ])
    assert.equal(
      generationRequest.safeParse({ ...request, ...extra }).success,
      false,
    );
});

test("Director keeps dress, adult model and optional location in the correct reference order", () => {
  const first = providerInput(
    generationRequest.parse(request),
    product,
    "garment",
  );
  assert.deepEqual(first.image_urls, [
    "garment",
    "https://www.wearbrief.com" + cast[0].image,
  ]);
  assert.ok(String(first.prompt).includes(locations[0].scene));
  assert.equal(first.aspect_ratio, "9:16");
  const director = {
    ...defaultDirectorBrief,
    model: randomUUID(),
    location: randomUUID(),
    prompt: "Track the hem as I walk.",
  };
  const parsed = generationRequest.parse({ ...request, director });
  assert.throws(() => providerInput(parsed, product, "garment", "person"));
  assert.throws(() =>
    providerInput(parsed, product, "garment", undefined, null, {
      locationUrl: "room",
    }),
  );
  const payload = providerInput(parsed, product, "garment", "person", null, {
    locationUrl: "room",
  });
  assert.deepEqual(payload.image_urls, ["garment", "person", "room"]);
  assert.match(String(payload.prompt), /image 3/u);
  assert.ok(String(payload.prompt).includes(director.prompt));
  const typed = providerInput(
    generationRequest.parse({
      ...request,
      director: { ...director, location: "custom", place: "Palm-lined coast" },
    }),
    product,
    "dress",
    "model",
  );
  assert.match(String(typed.prompt), /Palm-lined coast/);
  assert.deepEqual(typed.image_urls, ["dress", "model"]);
});

test("preview approval is bound to the parsed scene even if JSONB key order changes", () => {
  const scene = {
    ...defaultDirectorBrief,
    shot: "editorial" as const,
    prompt: "Look towards the sun.",
  };
  assert.equal(
    matchesDirectorPreview(
      Object.fromEntries(Object.entries(scene).reverse()),
      scene,
    ),
    true,
  );
  for (const change of [
    { model: "maya" },
    { location: "loft" },
    { seconds: 15 },
    { prompt: "Start again" },
    { ratio: "16:9" },
    { shot: "street" },
  ])
    assert.equal(matchesDirectorPreview({ ...scene, ...change }, scene), false);
  assert.equal(matchesDirectorPreview(undefined, scene), false);
});

test("the approved motion and duration reach Kling and MiniMax without losing the prompt", () => {
  for (const seconds of [5, 10, 15, 20, 25, 30] as const) {
    const director = {
      ...defaultDirectorBrief,
      seconds,
      prompt: "Walk along the pool, then glance at the camera.",
    };
    const body = {
      ...request,
      ...directorVideoFields(director),
      director,
      sourceAssetId: randomUUID(),
      confirmVideo: true,
    };
    const payload = providerInput(
      generationRequest.parse(body),
      product,
      "approved-image",
    );
    assert.equal(payload.image_url, "approved-image");
    assert.ok(String(payload.prompt).includes(directorMotion(director)));
    if (seconds === 5) assert.equal(body.model, "video-standard");
    else {
      assert.equal(body.model, "video-minimax");
      assert.equal(
        generationRequest.safeParse({ ...body, durationSeconds: seconds - 1 })
          .success,
        false,
      );
    }
  }
});
