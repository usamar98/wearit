"use client";
import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  canDoublePhoto,
  cleanupDimensions,
  cleanupLimits,
} from "@/lib/brands/product-photo-cleanup";
import { trackGrowth } from "@/lib/growth/client";
import css from "./ProductPhotoCleanup.module.css";

const sample = "/studio-scroll/jacket-ghost.webp";
type Source = {
  name: string;
  url: string;
  width: number;
  height: number;
  image: HTMLImageElement;
};
type Result = {
  url: string;
  removed: number;
  sampled: boolean;
  scale: number;
  tolerance: number;
};
function canvas(width: number, height: number) {
  const element = document.createElement("canvas");
  element.width = width;
  element.height = height;
  const ctx = element.getContext("2d");
  if (!ctx) throw new Error("This browser could not open an image canvas.");
  return { element, ctx };
}
function png(element: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) =>
    element.toBlob(
      (blob) =>
        blob
          ? resolve(blob)
          : reject(new Error("PNG export failed. Try a smaller image.")),
      "image/png",
    ),
  );
}
export default function ProductPhotoCleanup() {
  const [source, setSource] = useState<Source | null>(null),
    [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [tolerance, setTolerance] = useState(22),
    [scale, setScale] = useState(1);
  const urls = useRef({ original: "", result: "" }),
    sequence = useRef(0),
    worker = useRef<Worker | null>(null);
  useEffect(
    () => () => {
      sequence.current++;
      worker.current?.terminate();
      Object.values(urls.current).forEach(
        (url) => url && URL.revokeObjectURL(url),
      );
    },
    [],
  );
  const matches =
    !!result && result.scale === scale && result.tolerance === tolerance;
  function clearUrl(key: "original" | "result") {
    if (urls.current[key]) URL.revokeObjectURL(urls.current[key]);
    urls.current[key] = "";
  }
  async function processImage(
    original: Source,
    sensitivity: number,
    multiplier: number,
    token: number,
  ) {
    const { width, height } = original;
    if (multiplier !== 1 && (multiplier !== 2 || !canDoublePhoto(original)))
      throw new Error(
        "2× output exceeds the local image limit. Choose original size.",
      );
    const { element, ctx } = canvas(width, height);
    ctx.drawImage(original.image, 0, 0, width, height);
    const input = ctx.getImageData(0, 0, width, height);
    const runner = new Worker(
      new URL(
        "../../lib/brands/product-photo-cleanup.worker.ts",
        import.meta.url,
      ),
    );
    worker.current = runner;
    let response: { pixels: ArrayBuffer; removed: number; sampled: boolean };
    try {
      response = await new Promise((resolve, reject) => {
        runner.onmessage = ({ data }) =>
          data.error ? reject(new Error(data.error)) : resolve(data);
        runner.onerror = () =>
          reject(
            new Error("Local processing stopped. Try a smaller photograph."),
          );
        runner.postMessage(
          { pixels: input.data.buffer, width, height, tolerance: sensitivity },
          [input.data.buffer],
        );
      });
    } finally {
      runner.terminate();
      if (worker.current === runner) worker.current = null;
    }
    if (sequence.current !== token) return;
    ctx.putImageData(
      new ImageData(new Uint8ClampedArray(response.pixels), width, height),
      0,
      0,
    );
    let output = element;
    if (multiplier === 2) {
      const larger = canvas(width * 2, height * 2);
      larger.ctx.imageSmoothingEnabled = true;
      larger.ctx.imageSmoothingQuality = "high";
      larger.ctx.drawImage(element, 0, 0, width * 2, height * 2);
      output = larger.element;
    }
    const blob = await png(output);
    output.width = 0;
    element.width = 0;
    if (sequence.current !== token) return;
    clearUrl("result");
    urls.current.result = URL.createObjectURL(blob);
    setResult({
      url: urls.current.result,
      removed: response.removed,
      sampled: response.sampled,
      scale: multiplier,
      tolerance: sensitivity,
    });
  }
  function fail(cause: unknown, token: number) {
    if (sequence.current === token)
      setError(
        cause instanceof Error && !(cause instanceof DOMException)
          ? cause.message
          : "The image could not be decoded. Choose another JPEG, PNG or WebP.",
      );
  }
  async function load(file?: File) {
    const token = ++sequence.current;
    worker.current?.terminate();
    setBusy(true);
    setError("");
    setSource(null);
    setResult(null);
    clearUrl("original");
    clearUrl("result");
    setScale(1);
    try {
      let blob: Blob;
      if (file) blob = file;
      else {
        const response = await fetch(sample, { credentials: "omit" });
        if (!response.ok)
          throw new Error(
            "The sample could not load. Choose a photograph from your device.",
          );
        blob = await response.blob();
      }
      if (blob.size > cleanupLimits.bytes)
        throw new Error("Choose a photo up to 8 MB.");
      // Check intrinsic dimensions before allocating the decoded photo or worker buffers.
      cleanupDimensions(new Uint8Array(await blob.arrayBuffer()));
      if (sequence.current !== token) return;
      const url = URL.createObjectURL(blob);
      urls.current.original = url;
      const image = new window.Image();
      image.src = url;
      await image.decode();
      if (sequence.current !== token) return;
      const width = image.naturalWidth,
        height = image.naturalHeight;
      if (
        width < 1 ||
        height < 1 ||
        width * height > cleanupLimits.inputPixels ||
        Math.max(width, height) > cleanupLimits.edge
      )
        throw new Error("Choose a smaller photograph.");
      const original = {
        name: file?.name || "Sample jacket",
        url,
        width,
        height,
        image,
      };
      setSource(original);
      await processImage(original, tolerance, 1, token);
    } catch (cause) {
      fail(cause, token);
    } finally {
      if (sequence.current === token) setBusy(false);
    }
  }
  async function update() {
    if (!source || busy) return;
    const token = ++sequence.current;
    setBusy(true);
    setError("");
    try {
      await processImage(source, tolerance, scale, token);
    } catch (cause) {
      fail(cause, token);
    } finally {
      if (sequence.current === token) setBusy(false);
    }
  }
  return (
    <section aria-labelledby="cleanup-heading" className={css.tool}>
      <h2 id="cleanup-heading">Remove a product background</h2>
      <p>
        Choose a photograph with a plain backdrop or try the jacket sample. Your
        own file stays on this device.
      </p>
      <fieldset disabled={busy} className={css.controls}>
        <legend>Source photograph</legend>
        <label>
          Choose a product photo
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={(e) => {
              const file = e.currentTarget.files?.[0];
              e.currentTarget.value = "";
              if (file) void load(file);
            }}
          />
        </label>
        <button
          type="button"
          className="brand-plain"
          onClick={() => void load()}
        >
          Try the jacket sample
        </button>
      </fieldset>
      <small>
        JPEG, PNG or WebP · up to 8 MB, 4 megapixels and 4096 pixels on either
        side.
      </small>
      {error && <p role="alert">{error}</p>}
      {source && (
        <>
          <div className={css.preview}>
            <figure>
              <div>
                <Image
                  unoptimized
                  src={source.url}
                  alt="Original product photograph"
                  width={source.width}
                  height={source.height}
                />
              </div>
              <figcaption>
                Original · {source.width} × {source.height}
              </figcaption>
            </figure>
            <figure>
              <div className={css.checker}>
                {result && (
                  <Image
                    unoptimized
                    src={result.url}
                    alt="Product with transparent background"
                    width={source.width * result.scale}
                    height={source.height * result.scale}
                  />
                )}
              </div>
              <figcaption>
                Transparent PNG
                {result &&
                  " · " +
                    source.width * result.scale +
                    " × " +
                    source.height * result.scale}
              </figcaption>
            </figure>
          </div>
          <fieldset disabled={busy} className={css.controls}>
            <legend>Output settings</legend>
            <label>
              Background tolerance · {tolerance}
              <input
                type="range"
                min={0}
                max={100}
                value={tolerance}
                onChange={(e) => setTolerance(Number(e.target.value))}
              />
            </label>
            <label>
              Export size
              <select
                value={scale}
                onChange={(e) => setScale(Number(e.target.value))}
              >
                <option value={1}>Original dimensions</option>
                <option value={2} disabled={!canDoublePhoto(source)}>
                  2× browser enlargement
                </option>
              </select>
            </label>
            <button
              type="button"
              className="brand-plain"
              onClick={() => void update()}
              disabled={matches}
            >
              Apply settings
            </button>
          </fieldset>
          <small>
            A lower tolerance protects similar garment colors. Raise it to
            include more backdrop shades. Enlargement uses browser interpolation
            and preserves the original composition.
          </small>
        </>
      )}
      <div aria-live="polite" role="status">
        {busy
          ? "Processing photo on your device…"
          : result && source
            ? result.removed
              ? Math.round(
                  (100 * result.removed) / (source.width * source.height),
                ) + "% of the source pixels were cleared."
              : result.sampled
                ? "No matching border pixels were cleared. Try a higher tolerance."
                : "The border has no opaque backdrop to sample. Existing transparency was preserved."
            : ""}
      </div>
      {result && source && matches && !busy && (
        <a
          className="brand-primary"
          href={result.url}
          download={
            "wearbrief-" +
            source.name
              .replace(/\.[^.]+$/, "")
              .replace(/[^a-z\d-]+/gi, "-")
              .slice(0, 60) +
            "-transparent.png"
          }
          onClick={() => trackGrowth("tool_result")}
        >
          Download transparent PNG
        </a>
      )}
      {result && !matches && (
        <p>Apply the new settings to update your preview and download.</p>
      )}
      <aside>
        <h3>Work with a detailed background</h3>
        <p>
          For fine lace or a modeled garment against a busy scene, open the
          private studio and review its AI processing price.
        </p>
        <div className={css.links}>
          <Link
            href="/brands/studio/media-tools?tool=background-remove"
            prefetch={false}
          >
            AI background removal
          </Link>
          <Link
            href="/brands/studio/media-tools?tool=image-upscale"
            prefetch={false}
          >
            AI image upscaling
          </Link>
        </div>
      </aside>
    </section>
  );
}
