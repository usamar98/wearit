"use client";

import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import type { Asset } from "@/lib/brands/content";
import styles from "./merchant-product-import.module.css";

type Props = {
  workspace: string;
  ensureWorkspace?: () => Promise<string>;
  initialUrl?: string;
  disabled?: boolean;
  onImport: (asset: Asset, productId: string, workspace: string) => void;
  onBusyChange?: (busy: boolean) => void;
};

export function MerchantProductImport({ workspace, ensureWorkspace, initialUrl = "", disabled, onImport, onBusyChange }: Props) {
  const [url, setUrl] = useState(initialUrl);
  const [permission, setPermission] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const active = useRef<AbortController | null>(null);
  const field = useId();
  useEffect(() => () => active.current?.abort(), []);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!permission || disabled || active.current) return;
    const controller = new AbortController();
    active.current = controller;
    setBusy(true);
    setError("");
    onBusyChange?.(true);
    try {
      const destination = workspace || await ensureWorkspace?.();
      if (!destination) throw new Error("Sign in to save this product.");
      const response = await fetch("/api/brands/products/import?workspace=" + encodeURIComponent(destination), {
        method: "POST", headers: { "Content-Type": "application/json" }, signal: controller.signal,
        body: JSON.stringify({ url: url.trim(), permission }),
      });
      const result = await response.json();
      if (!response.ok || !result.asset?.approved || !result.productId)
        throw new Error(result.error || "This product could not be imported. Upload your photo instead.");
      if (!controller.signal.aborted) onImport(result.asset, result.productId, destination);
    } catch (cause) {
      if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : "The import could not be completed. Upload a photo instead.");
    } finally {
      active.current = null;
      if (!controller.signal.aborted) setBusy(false);
      onBusyChange?.(false);
    }
  }

  return <form className={styles.form} onSubmit={submit} aria-label="Import a merchant product" aria-busy={busy}>
    <label htmlFor={field}>Product URL</label>
    <div className={styles.row}>
      <input id={field} type="url" inputMode="url" autoComplete="off" spellCheck={false} required
        placeholder="https://your-store.com/products/…" maxLength={1000} value={url} disabled={disabled || busy}
        onChange={event => { setUrl(event.target.value); setError(""); }} />
      <button type="submit" disabled={disabled || busy || !url.trim() || !permission}>
        {busy ? "Importing…" : "Import product"}
      </button>
    </div>
    <label className={styles.permission}><input type="checkbox" checked={permission} disabled={disabled || busy}
      onChange={event => setPermission(event.target.checked)} /> I own this product or have permission to use its images commercially.</label>
    {error && <p role="alert">{error}</p>}
  </form>;
}
