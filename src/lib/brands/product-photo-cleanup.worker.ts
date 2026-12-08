import { removeBorderBackground } from "./product-photo-cleanup";

self.onmessage = (
  event: MessageEvent<{
    pixels: ArrayBuffer;
    width: number;
    height: number;
    tolerance: number;
  }>,
) => {
  try {
    const { pixels, width, height, tolerance } = event.data;
    const stats = removeBorderBackground(
      new Uint8ClampedArray(pixels),
      width,
      height,
      tolerance,
    );
    self.postMessage({ pixels, ...stats }, { transfer: [pixels] });
  } catch (error) {
    self.postMessage({
      error:
        error instanceof Error
          ? error.message
          : "The image could not be processed.",
    });
  }
};
