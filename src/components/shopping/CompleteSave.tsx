"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { Bookmark } from "lucide-react";
import { trackGrowth } from "@/lib/growth/client";
import type { Market } from "@/lib/shopping/types";
import { request } from "./client";
import { Feedback } from "./shared";

export default function CompleteSave({
  name,
  market,
  budgetCents,
  garmentIds,
  offerIds,
  guest,
  returnTo,
  copy,
}: {
  name: string;
  market: Market;
  budgetCents: number;
  garmentIds: string[];
  offerIds: string[];
  guest: boolean;
  returnTo: string;
  copy: boolean;
}) {
  const [title, setTitle] = useState(name.slice(0, 80));
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState({ signature: "", id: "" });
  const [error, setError] = useState<Error | null>(null);
  const requests = useRef(new Map<string, string>());
  const saving = useRef(false);
  const signature = JSON.stringify({
    name: title.trim(),
    market,
    budgetCents,
    garmentIds,
    offerIds,
  });
  const isSaved = saved.signature === signature;
  async function save() {
    if (saving.current || isSaved || !title.trim()) return;
    saving.current = true;
    setBusy(true);
    setError(null);
    try {
      const key = requests.current.get(signature) ?? crypto.randomUUID();
      requests.current.set(signature, key);
      const { id } = await request<{ id: string }>("/api/closet/outfits", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          key,
          name: title.trim(),
          market,
          budgetCents,
          garmentIds,
          offerIds,
        }),
      });
      setSaved({ signature, id });
      trackGrowth("outfit_saved", id);
    } catch (e) {
      setError(e as Error);
    } finally {
      saving.current = false;
      setBusy(false);
    }
  }
  return (
    <div className="complete-save">
      <div className="complete-inline">
        <label>
          Outfit name
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={80}
            disabled={busy}
          />
        </label>
        {guest ? (
          <Link
            className="button secondary"
            href={"/login?next=" + encodeURIComponent(returnTo)}
          >
            Sign in to save outfit
          </Link>
        ) : isSaved ? (
          <Link
            className="button secondary"
            href={"/saved?collection=" + saved.id}
          >
            View saved outfit
          </Link>
        ) : (
          <button
            type="button"
            className="button"
            disabled={!title.trim() || busy}
            onClick={save}
          >
            <Bookmark size={16} aria-hidden="true" />
            {busy ? "Saving…" : copy ? "Save as new outfit" : "Save outfit"}
          </button>
        )}
      </div>
      <Feedback error={error} returnTo={returnTo} />
    </div>
  );
}
