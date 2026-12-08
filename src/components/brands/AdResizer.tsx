"use client";

import { useEffect, useRef, useState } from "react";
import { trackGrowth } from "@/lib/growth/client";
import styles from "./BrandResources.module.css";

const sizes = {
  Portrait: [1080, 1350, "4:5"],
  Square: [1080, 1080, "1:1"],
  Vertical: [1080, 1920, "9:16"],
  Landscape: [1920, 1080, "16:9"],
} as const;

type SourcePhoto = { name: string; url: string };

export function AdResizer({ library = [] }: { library?: SourcePhoto[] }) {
  const [layout, setLayout] = useState<keyof typeof sizes>("Portrait");
  const [fit, setFit] = useState("crop");
  const [position, setPosition] = useState(50);
  const [type, setType] = useState("image/png");
  const [transparent, setTransparent] = useState(false);
  const [source, setSource] = useState<HTMLImageElement | null>(null);
  const [selectedAsset, selectAsset] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const sequence = useRef(0);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [width, height, ratio] = sizes[layout];

  async function loadImage(file?: File, asset?: SourcePhoto) {
    const request = ++sequence.current;
    selectAsset(asset?.url ?? "");
    setError("");
    setSource(null);
    setBusy(true);
    let localUrl = "";
    try {
      let raster: Blob | undefined = file;
      if (asset) {
        const response = await fetch(asset.url, { cache: "no-store", referrerPolicy: "no-referrer" });
        if (!response.ok || Number(response.headers.get("content-length")) > 12 * 1024 * 1024)
          throw new Error("Choose an approved workspace photograph up to 12 MB.");
        raster = await response.blob();
      }
      if (raster && (!["image/jpeg", "image/png", "image/webp"].includes(raster.type) || raster.size > 12 * 1024 * 1024))
        throw new Error("Choose a JPEG, PNG or WebP up to 12 MB.");
      const photo = new Image();
      if (raster) localUrl = URL.createObjectURL(raster);
      photo.src = localUrl || "/home-studio/ivory-blazer-model.webp";
      await photo.decode();
      if (photo.naturalWidth * photo.naturalHeight > 32_000_000)
        throw new Error("Choose an image under 32 megapixels.");
      if (request === sequence.current) setSource(photo);
    } catch (cause) {
      if (request === sequence.current) {
        selectAsset("");
        setError(cause instanceof Error && !(cause instanceof DOMException) ? cause.message : "This image could not be opened. Choose another photo.");
      }
    } finally {
      if (localUrl) URL.revokeObjectURL(localUrl);
      if (request === sequence.current) setBusy(false);
    }
  }

  useEffect(() => {
    const ctx = canvas.current?.getContext("2d");
    if (!ctx || !source) return;
    ctx.clearRect(0, 0, width, height);
    if (type === "image/jpeg" || !transparent) {
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, width, height);
    }
    const sx = width / source.naturalWidth, sy = height / source.naturalHeight;
    const scale = fit === "crop" ? Math.max(sx, sy) : Math.min(sx, sy);
    const w = source.naturalWidth * scale, h = source.naturalHeight * scale;
    const fraction = fit === "crop" ? position / 100 : 0.5;
    ctx.drawImage(source, (width - w) * fraction, (height - h) * fraction, w, h);
  }, [source, fit, height, width, position, transparent, type]);

  function download() {
    canvas.current?.toBlob(blob => {
      if (!blob) return setError("The browser could not export that image. Try a different format.");
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `wearbrief-ad-${width}x${height}.${type === "image/jpeg" ? "jpg" : "png"}`;
      document.body.append(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1500);
      trackGrowth("tool_result");
    }, type, 0.88);
  }

  return <section className={styles.tool} aria-labelledby="resize-heading">
    <h2 id="resize-heading">Resize a fashion ad</h2>
    <p>Your photo stays in your browser. Start with your own image or try the ivory blazer.</p>
    <div className={styles.resizer}>
      <div className={styles.resizeFields}>
        <label>Product or ad image
          <input type="file" accept="image/png,image/jpeg,image/webp" onChange={event => {
            const file = event.target.files?.[0];
            if (file) void loadImage(file);
          }} />
        </label>
        <button className="brand-plain" type="button" onClick={() => void loadImage()}>Use the sample blazer</button>
        {library.length > 0 && <label>Approved workspace photo<select value={selectedAsset} onChange={event => {
          const asset = library.find(item => item.url === event.target.value);
          if (asset) void loadImage(undefined, asset);
        }}>
          <option value="" disabled>Choose a saved photo</option>
          {library.map(asset => <option key={asset.url} value={asset.url}>{asset.name}</option>)}
        </select></label>}
        <label>Layout<select value={layout} onChange={event => {
          setLayout(event.target.value as keyof typeof sizes);
          trackGrowth("tool_result");
        }}>
          {Object.keys(sizes).map(name => <option key={name}>{name}</option>)}
        </select></label>
        <label>Framing<select value={fit} onChange={event => setFit(event.target.value)}>
          <option value="crop">Crop to fill</option><option value="contain">Fit entire image</option>
        </select></label>
        {fit === "crop" && <label>Crop position<input type="range" min="0" max="100" value={position} onChange={event => setPosition(Number(event.target.value))} /></label>}
        <label>File format<select value={type} onChange={event => setType(event.target.value)}>
          <option value="image/png">PNG</option><option value="image/jpeg">JPEG · compressed</option>
        </select></label>
        {type === "image/png" && <label className={styles.check}>
          <input type="checkbox" checked={transparent} onChange={event => setTransparent(event.target.checked)} />Keep transparency and empty margins
        </label>}
        <button className="brand-primary" type="button" disabled={!source || busy} onClick={download}>Download resized ad</button>
      </div>
      <div className={styles.resizePreview}>
        {source ? <canvas ref={canvas} width={width} height={height} aria-label="Resized ad preview" /> :
          <div className={styles.emptyPreview} style={{ aspectRatio: width / height }}>{busy ? "Opening image…" : ratio}</div>}
        <output>{width} × {height} pixels · {ratio} aspect ratio</output>
        {error && <p role="alert">{error}</p>}
      </div>
    </div>
  </section>;
}
