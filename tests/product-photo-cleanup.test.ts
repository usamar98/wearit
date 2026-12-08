import assert from "node:assert/strict";
import test from "node:test";
import sharp from "sharp";
import {
  canDoublePhoto,
  cleanupDimensions,
  cleanupLimits,
  removeBorderBackground,
} from "../src/lib/brands/product-photo-cleanup";

test("color removal only traverses connected edges and retains an enclosed matching lining", () => {
  const width = 9,
    height = 9,
    pixels = new Uint8ClampedArray(width * height * 4).fill(255);
  function fill(x: number, y: number, color: number, alpha = 255) {
    pixels.set([color, color, color, alpha], (y * width + x) * 4);
  }
  for (let y = 2; y < 7; y++) for (let x = 2; x < 7; x++) fill(x, y, 20);
  fill(4, 4, 255);
  fill(1, 1, 247);
  fill(0, 4, 255, 0);
  fill(3, 3, 20, 128);
  const { removed } = removeBorderBackground(pixels, width, height, 12);
  assert.equal(removed, 55);
  assert.equal(pixels[(1 * width + 1) * 4 + 3], 0);
  assert.deepEqual(
    [...pixels.slice((4 * width + 4) * 4, (4 * width + 4) * 4 + 4)],
    [255, 255, 255, 255],
  );
  assert.deepEqual(
    [...pixels.slice((3 * width + 3) * 4, (3 * width + 3) * 4 + 4)],
    [20, 20, 20, 128],
  );
});
test("an already-transparent border leaves a cutout untouched", () => {
  const pixels = new Uint8ClampedArray(3 * 3 * 4);
  pixels.set([201, 80, 70, 255], 4 * 4);
  assert.deepEqual(removeBorderBackground(pixels, 3, 3, 30), {
    removed: 0,
    sampled: false,
  });
  assert.equal(pixels[4 * 4 + 3], 255);
});
test("image dimensions and scale are bounded before image decoding", async () => {
  for (const format of ["jpeg", "png", "webp"] as const) {
    const image = await sharp({
      create: { width: 17, height: 11, channels: 3, background: "#ddcccc" },
    })
      .toFormat(format)
      .toBuffer();
    assert.deepEqual(cleanupDimensions(image), { width: 17, height: 11 });
    assert.throws(() => cleanupDimensions(image.subarray(0, 9)));
  }
  const png = await sharp({
    create: { width: 10, height: 10, channels: 3, background: "#fff" },
  })
    .png()
    .toBuffer();
  png.writeUInt32BE(99999, 16);
  assert.throws(() => cleanupDimensions(png), /4 megapixels/);
  assert.throws(
    () => cleanupDimensions(new Uint8Array(cleanupLimits.bytes + 1)),
    /8 MB/,
  );
  assert.throws(() =>
    cleanupDimensions(new TextEncoder().encode("<svg></svg>")),
  );
  assert.equal(canDoublePhoto({ width: 1700, height: 1000 }), true);
  assert.equal(canDoublePhoto({ width: 2500, height: 1600 }), false);
});
