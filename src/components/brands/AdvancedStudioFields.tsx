"use client";

import Image from "next/image";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { modelAges, modelBodyTypes } from "@/lib/brands/fal-contract";
import { assetUrl, type Asset } from "@/lib/brands/content";
import { getProfile } from "./GenerationStudioExtras";
import { studioRequest } from "./useAdvancedStudioJobs";
import styles from "./advanced-studio.module.css";

export type StudioProduct = { id: string; name: string; asset_id?: string | null };

export function ModelTraits() {
  return (
    <div className={styles.fields}>
      <label>Model name<input name="name" required maxLength={80} autoComplete="off" placeholder="e.g. Spring lookbook model" /></label>
      <div className={styles.pair}>
        <label>Age range<select name="age" defaultValue={modelAges[1]}>{modelAges.map(v => <option key={v}>{v}</option>)}</select></label>
        <label>Body type<select name="bodyType" defaultValue="Average">{modelBodyTypes.map(v => <option key={v}>{v}</option>)}</select></label>
      </div>
      <label>Appearance<input name="appearance" required maxLength={120} placeholder="e.g. Warm brown skin, freckles, oval face" /></label>
      <label>Hair<input name="hair" required maxLength={120} placeholder="e.g. Dark, chin-length curls" /></label>
    </div>
  );
}

export function OutfitProducts({ workspace, products, selected, onSelect, models }: {
  workspace: string; products: StudioProduct[]; selected: string[]; onSelect: (ids: string[]) => void; models: Asset[];
}) {
  return (
    <>
      <fieldset className={styles.productGroup}>
        <legend>Additional garments</legend>
        <p>Choose one to three other products to wear in the same photograph.</p>
        <div className={styles.tiles}>
          {products.map(item => (
            <label key={item.id} className={styles.tile}>
              <input type="checkbox" value={item.id} checked={selected.includes(item.id)}
                disabled={!selected.includes(item.id) && selected.length >= 3}
                onChange={e => onSelect(e.target.checked ? [...selected, item.id] : selected.filter(id => id !== item.id))} />
              <Image unoptimized width={44} height={54} src={assetUrl(workspace, item.asset_id!)} alt="" />
              <span>{item.name}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <label>Model for this outfit
        <select name="modelAsset" defaultValue="">
          <option value="">Create a synthetic model for this photo</option>
          {models.map(asset => <option key={asset.id} value={asset.id}>{getProfile(asset)?.name ?? asset.name}</option>)}
        </select>
      </label>
    </>
  );
}

export function AdScript({ product, value, onChange }: {
  product?: StudioProduct; value: string; onChange: (value: string) => void;
}) {
  const name = product?.name && product.name.length <= 54 && product.name.trim().split(/\s+/).length <= 8
    ? product.name : "this piece";
  const hooks = [
    ["Introduce the product", `Meet ${name}. Here’s a closer look at the details.`],
    ["Show the details", `Take a closer look at ${name}, from the silhouette to the finishing touches.`],
    ["Style the look", `How would you style ${name}? Here’s one way to wear it.`],
  ];
  const words = value.trim() ? value.trim().split(/\s+/).length : 0;
  return (
    <div className={styles.fields}>
      <label>Spoken script
        <textarea name="script" required maxLength={200} rows={4} value={value}
          aria-describedby="talking-ad-script-limit" onChange={e => onChange(e.target.value)}
          placeholder="Write the words the presenter should say." />
      </label>
      <span id="talking-ad-script-limit" className={styles.helper} role={words > 24 ? "alert" : undefined}>
        {words} / 24 words · 10-second ad
      </span>
      <fieldset className={styles.hooks}>
        <legend>Script starters</legend>
        <div>{hooks.map(([label, script]) => <button type="button" key={label} onClick={() => onChange(script)}>{label}</button>)}</div>
      </fieldset>
    </div>
  );
}

export function MotionReferenceUpload({ workspace, onUpload }: {
  workspace: string; onUpload: (file: Asset) => void;
}) {
  const router = useRouter();
  const file = useRef<HTMLInputElement>(null);
  const [permission, setPermission] = useState(false);
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const [message, setMessage] = useState("");
  async function upload() {
    const clip = file.current?.files?.[0];
    if (!clip || !permission) { setMessage("Choose an MP4 and confirm permission to use it."); return; }
    if (clip.size > 3 * 1024 * 1024) { setMessage("Choose an MP4 under 3 MB."); return; }
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setMessage("");
    try {
      const data = new FormData();
      data.set("file", clip); data.set("permission", "yes"); data.set("kind", "video");
      data.set("name", clip.name.replace(/\.mp4$/i, "").trim().slice(0, 160) || "Motion reference");
      const result = await studioRequest<Asset>("/api/brands/assets?" + new URLSearchParams({ workspace }), { method: "POST", body: data });
      onUpload(result);
      setMessage("Motion reference uploaded and selected.");
      setPermission(false);
      if (file.current) file.current.value = "";
      router.refresh();
    } catch (e) { setMessage(e instanceof Error ? e.message : "Upload failed. Please try again."); }
    finally { lock.current = false; setBusy(false); }
  }
  return (
    <details className={styles.upload}>
      <summary>Upload a motion reference</summary>
      <label>Motion reference file<input type="file" ref={file} accept="video/mp4,.mp4" disabled={busy} /></label>
      <p className={styles.helper}>MP4, 3–10 seconds, up to 3 MB.</p>
      <label className={styles.check}><input type="checkbox" checked={permission} disabled={busy}
        onChange={e => setPermission(e.target.checked)} />I have permission to use this video commercially.</label>
      <button type="button" className={styles.outline} disabled={busy} onClick={upload}>{busy ? "Uploading…" : "Upload reference"}</button>
      {message && <p role="status">{message}</p>}
    </details>
  );
}
