import assert from "node:assert/strict";
import test from "node:test";
import type { Asset } from "../src/lib/brands/content";
import { isMicroLook } from "../src/lib/brands/micro-look";

test("the look approval stage recognizes on-model photography and excludes unrelated generated assets", () => {
  const base: Asset = { id: "look", name: "Linen jacket", kind: "image", approved: false, mime: "image/jpeg" };
  const asset = (metadata: Record<string, unknown>): Asset => ({
    ...base, metadata: { provider: "fal", jobId: "existing-job", ...metadata },
  });
  assert.ok(isMicroLook(asset({ model: "standard", syntheticModel: true })));
  assert.ok(isMicroLook(asset({ model: "editorial", modelAssetId: "cast-model" })));
  assert.ok(isMicroLook(asset({ model: "tryon" })));
  assert.equal(isMicroLook(asset({ model: "standard", style: "Catalog" })), false);
  assert.equal(isMicroLook(asset({ model: "standard", style: "On-model", composition: "Flat lay" })), false);
  assert.equal(isMicroLook(asset({ model: "brand-model", syntheticModel: true })), false);
  assert.equal(isMicroLook(asset({ model: "background-remove", style: "On-model" })), false);
  assert.equal(isMicroLook({ ...asset({ model: "standard", style: "On-model" }), kind: "product" }), false);
  assert.equal(isMicroLook(base), false);
});
