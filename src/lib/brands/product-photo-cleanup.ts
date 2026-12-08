export const cleanupLimits = {
  bytes: 8 * 1024 * 1024,
  inputPixels: 4_194_304,
  outputPixels: 8_388_608,
  edge: 4096,
};
type Dimensions = { width: number; height: number };
const invalid = () => new Error("Choose a valid still JPEG, PNG or WebP.");

function bounded(width: number, height: number): Dimensions {
  if (
    !Number.isSafeInteger(width) ||
    !Number.isSafeInteger(height) ||
    width < 1 ||
    height < 1
  )
    throw invalid();
  if (
    width > cleanupLimits.edge ||
    height > cleanupLimits.edge ||
    width * height > cleanupLimits.inputPixels
  )
    throw new Error(
      "Choose a photo up to 4 megapixels with each side at most 4096 pixels.",
    );
  return { width, height };
}
export function cleanupDimensions(bytes: Uint8Array): Dimensions {
  if (bytes.length > cleanupLimits.bytes)
    throw new Error("Choose a photo up to 8 MB.");
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const tag = (i: number) => String.fromCharCode(...bytes.subarray(i, i + 4));
  if (
    bytes.length >= 33 &&
    tag(0) === "\x89PNG" &&
    view.getUint32(4) === 0x0d0a1a0a &&
    tag(12) === "IHDR" &&
    view.getUint32(8) === 13
  ) {
    const size = bounded(view.getUint32(16), view.getUint32(20));
    for (let p = 8; p + 12 <= bytes.length; ) {
      const length = view.getUint32(p);
      if (length > bytes.length - p - 12) throw invalid();
      if (tag(p + 4) === "acTL")
        throw new Error(
          "Choose a still image. Animated images are unsupported.",
        );
      if (tag(p + 4) === "IEND") return size;
      p += 12 + length;
    }
    throw invalid();
  }
  if (bytes.length > 12 && tag(0) === "RIFF" && tag(8) === "WEBP") {
    let canvas: Dimensions | undefined;
    const end = view.getUint32(4, true) + 8;
    if (end > bytes.length) throw invalid();
    for (let p = 12; p + 8 <= end; ) {
      const kind = tag(p),
        length = view.getUint32(p + 4, true),
        start = p + 8;
      if (length > end - start) throw invalid();
      if (
        kind === "ANIM" ||
        kind === "ANMF" ||
        (kind === "VP8X" && bytes[start] & 2)
      )
        throw new Error(
          "Choose a still image. Animated images are unsupported.",
        );
      if (kind === "VP8X" && length === 10) {
        const u24 = (i: number) =>
          bytes[i] + (bytes[i + 1] << 8) + (bytes[i + 2] << 16);
        canvas = bounded(u24(start + 4) + 1, u24(start + 7) + 1);
      }
      if (
        kind === "VP8 " &&
        length >= 10 &&
        bytes[start + 3] === 0x9d &&
        bytes[start + 4] === 1 &&
        bytes[start + 5] === 0x2a
      ) {
        const frame = bounded(
          view.getUint16(start + 6, true) & 0x3fff,
          view.getUint16(start + 8, true) & 0x3fff,
        );
        if (
          canvas &&
          (canvas.width !== frame.width || canvas.height !== frame.height)
        )
          throw invalid();
        return frame;
      }
      if (kind === "VP8L" && length >= 5 && bytes[start] === 0x2f) {
        const bits = view.getUint32(start + 1, true);
        const frame = bounded(
          1 + (bits & 0x3fff),
          1 + ((bits >>> 14) & 0x3fff),
        );
        if (
          canvas &&
          (canvas.width !== frame.width || canvas.height !== frame.height)
        )
          throw invalid();
        return frame;
      }
      p = start + length + (length % 2);
    }
    throw invalid();
  }
  if (bytes[0] === 0xff && bytes[1] === 0xd8) {
    for (let p = 2; p + 4 < bytes.length; ) {
      if (bytes[p++] !== 0xff) throw invalid();
      while (bytes[p] === 0xff) p++;
      const marker = bytes[p++];
      if (marker === 0xda || marker === 0xd9 || p + 2 > bytes.length)
        throw invalid();
      const length = view.getUint16(p);
      if (length < 2 || length > bytes.length - p) throw invalid();
      if (
        marker >= 0xc0 &&
        marker <= 0xcf &&
        ![0xc4, 0xc8, 0xcc].includes(marker)
      ) {
        if (length < 8) throw invalid();
        return bounded(view.getUint16(p + 5), view.getUint16(p + 3));
      }
      p += length;
    }
  }
  throw invalid();
}

export function canDoublePhoto({ width, height }: Dimensions) {
  return (
    width * height * 4 <= cleanupLimits.outputPixels &&
    Math.max(width, height) * 2 <= cleanupLimits.edge
  );
}

/** Mask only four-connected regions matching the dominant opaque border color. */
export function removeBorderBackground(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  tolerance: number,
) {
  bounded(width, height);
  if (
    data.length !== width * height * 4 ||
    !Number.isInteger(tolerance) ||
    tolerance < 0 ||
    tolerance > 100
  )
    throw invalid();
  const bins = new Uint16Array(4096);
  const sums = new Uint32Array(4096 * 3);
  let dominant = 0;
  function sample(pixel: number) {
    const p = pixel * 4;
    if (data[p + 3] < 230) return;
    const bin =
      ((data[p] >> 4) << 8) | ((data[p + 1] >> 4) << 4) | (data[p + 2] >> 4);
    bins[bin]++;
    sums[bin * 3] += data[p];
    sums[bin * 3 + 1] += data[p + 1];
    sums[bin * 3 + 2] += data[p + 2];
    if (bins[bin] > bins[dominant]) dominant = bin;
  }
  function border(visit: (pixel: number) => void) {
    for (let x = 0; x < width; x++) {
      visit(x);
      if (height > 1) visit((height - 1) * width + x);
    }
    for (let y = 1; y < height - 1; y++) {
      visit(y * width);
      if (width > 1) visit(y * width + width - 1);
    }
  }
  border(sample);
  if (!bins[dominant]) return { removed: 0, sampled: false };
  const target = [0, 1, 2].map((i) => sums[dominant * 3 + i] / bins[dominant]);
  const limit = tolerance * tolerance * 3;
  const count = width * height;
  const queue = new Uint32Array(count),
    visited = new Uint8Array(count);
  let front = 0,
    back = 0,
    removed = 0;
  function consider(pixel: number) {
    if (visited[pixel]) return;
    visited[pixel] = 1;
    const p = pixel * 4;
    const distance =
      (data[p] - target[0]) ** 2 +
      (data[p + 1] - target[1]) ** 2 +
      (data[p + 2] - target[2]) ** 2;
    if (data[p + 3] !== 0 && distance > limit) return;
    if (data[p + 3] !== 0) {
      data[p + 3] = 0;
      removed++;
    }
    queue[back++] = pixel;
  }
  border(consider);
  while (front < back) {
    const pixel = queue[front++],
      x = pixel % width;
    if (x > 0) consider(pixel - 1);
    if (x < width - 1) consider(pixel + 1);
    if (pixel >= width) consider(pixel - width);
    if (pixel < count - width) consider(pixel + width);
  }
  return { removed, sampled: true };
}
