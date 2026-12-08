import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import sharp from "sharp";
import {
  generationRequest,
  type ImageUtility,
} from "../src/lib/brands/fal-contract";
import {
  providerInput,
  studioQuotes,
  submissionIssue,
} from "../src/lib/brands/fal-registry";
import { importFalMedia } from "../src/lib/brands/fal-transport";
import { inspectUtilitySource } from "../src/lib/brands/image-utility";

const env = {
  ENABLE_BRAND_GENERATION: "true",
  ENABLE_BRAND_IMAGE_UTILITIES: "true",
  FAL_KEY: "fixture",
  FAL_PRICING_VERIFIED_AT: "2026-12-08",
  BRAND_GENERATION_CREDIT_USD: "0.05",
};
const now = Date.parse("2026-12-08T12:00:00Z");
const output = { image: { url: "https://v3.fal.media/files/fixture.png" } };
const src = { width: 40, height: 32 };
const png = (width: number, height: number, alpha: number) =>
  sharp({
    create: {
      width,
      height,
      channels: 4,
      background: { r: 121, g: 97, b: 51, alpha },
    },
  })
    .png()
    .toBuffer();
const transport =
  (bytes: Buffer): typeof fetch =>
  async () =>
    new Response(new Uint8Array(bytes));

test("image utilities need independent opt-in, include only documented inputs and keep server quotes bounded", () => {
  const quotes = studioQuotes(env, now);
  for (const key of ["background-remove", "image-upscale"] as const) {
    const quote = quotes.find((q) => q.key === key)!;
    assert.equal(quote.enabled, true);
    assert.equal(
      quote.estimatedUsd,
      key === "background-remove" ? 0.018 : 0.12,
    );
    assert.equal(quote.credits, key === "background-remove" ? 1 : 3);
    for (const override of [
      { ENABLE_BRAND_IMAGE_UTILITIES: "false" },
      { BRAND_PROVIDER_PAUSED: "true" },
      { FAL_PRICING_VERIFIED_AT: "2025-12-08" },
    ])
      assert.equal(
        studioQuotes({ ...env, ...override }, now).find((q) => q.key === key)
          ?.enabled,
        false,
      );
    const input = generationRequest.parse({
      workspaceId: randomUUID(),
      productId: randomUUID(),
      requestKey: randomUUID(),
      model: key,
      sourceAssetId: randomUUID(),
      rightsConfirmed: true,
      confirmUsd: quote.estimatedUsd,
      confirmCredits: quote.credits,
    });
    assert.equal(submissionIssue(input, quote), null);
    assert.deepEqual(
      providerInput(input, null, "signed-source"),
      key === "background-remove"
        ? { image_url: "signed-source" }
        : {
            image_url: "signed-source",
            upscale_factor: 2,
            creativity: 0.15,
            resemblance: 0.9,
            enable_safety_checker: true,
          },
    );
    assert.equal(
      generationRequest.safeParse({ ...input, sourceAssetId: undefined })
        .success,
      false,
    );
    assert.equal(
      generationRequest.safeParse({
        ...input,
        prompt: "custom",
        upscale_factor: 4,
      }).success,
      false,
    );
  }
});
test("decodes private pixels, rejects oversized sources and verifies single-image fal responses", async () => {
  assert.deepEqual(
    await inspectUtilitySource(
      await png(src.width, src.height, 1),
      "image-upscale",
    ),
    src,
  );
  const big = await png(1001, 1000, 1);
  await assert.rejects(inspectUtilitySource(big, "image-upscale"));
  await assert.rejects(
    inspectUtilitySource(Buffer.from("invalid"), "background-remove"),
  );
  assert.deepEqual(await inspectUtilitySource(big, "background-remove"), {
    width: 1001,
    height: 1000,
  });
  const resized = await png(80, 64, 1);
  const transformed = await importFalMedia(output, false, transport(resized), {
    key: "image-upscale",
    source: src,
  });
  assert.equal(transformed.mime, "image/jpeg");
  assert.equal((await sharp(transformed.bytes).metadata()).width, 80);
  await assert.rejects(
    importFalMedia(output, false, transport(big), {
      key: "image-upscale",
      source: src,
    }),
    /size/,
  );
});
test("cutouts retain actual transparency and bytes can be reopened as PNG", async () => {
  const bytes = await png(40, 32, 0.5);
  const utility = { key: "background-remove" as ImageUtility, source: src };
  const file = await importFalMedia(output, false, transport(bytes), utility);
  assert.equal(file.mime, "image/png");
  assert.equal(file.extension, "png");
  const alpha = await sharp(file.bytes)
    .extractChannel("alpha")
    .raw()
    .toBuffer();
  assert.ok(alpha.every((n) => n === 128));
  for (const opaque of [
    await png(40, 32, 1),
    await png(40, 32, 0),
    await sharp(bytes).jpeg().toBuffer(),
  ])
    await assert.rejects(
      importFalMedia(output, false, transport(opaque), utility),
    );
  await assert.rejects(
    importFalMedia(
      { images: [output.image] },
      false,
      transport(bytes),
      utility,
    ),
  );
  await assert.rejects(
    importFalMedia(
      { image: { url: "https://untrusted.invalid/file.png" } },
      false,
      transport(bytes),
      utility,
    ),
  );
});
