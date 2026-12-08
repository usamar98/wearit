"use client";
import {trackGrowth} from "@/lib/growth/client";
import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import Image from "next/image";
import {
  Bookmark,
  Camera,
  Check,
  ExternalLink,
  Image as ImageIcon,
  SlidersHorizontal,
} from "lucide-react";
import {
  markets,
  money,
  type Market,
  type Offer,
  tryable,
} from "@/lib/shopping/types";
import { ApiError, request } from "./client";

export function MarketField({
  market,
  change,
}: {
  market: Market;
  change: (m: Market) => void;
}) {
  return (
    <label>
      Shopping country & currency
      <select value={market} onChange={(e) => change(e.target.value as Market)}>
        {Object.entries(markets).map(([code, m]) => (
          <option key={code} value={code}>
            {m.name} · {m.currency}
          </option>
        ))}
      </select>
    </label>
  );
}
export function Feedback({ error, returnTo }: { error: Error | null; returnTo?: string }) {
  const path = usePathname();
  if (!error) return null;
  const status = error instanceof ApiError ? error.status : 0;
  return (
    <div className="shop-feedback" role="alert">
      {error.message}{" "}
      {status === 401 && (
        <Link href={"/login?next=" + encodeURIComponent(returnTo || path || "/discover")}>
          Sign in
        </Link>
      )}
      {(status === 402 || status === 403) && (
        <Link href="/billing">View personal billing</Link>
      )}
    </div>
  );
}
export function saveProduct(id: string) {
  return request("/api/wardrobe", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action: "saveProduct", offerId: id }),
  });
}
export function OfferCard({
  offer: p,
  compare,
  busy = false,
  returnTo,
}: {
  offer: Offer;
  compare?: (p: Offer) => void;
  busy?: boolean;
  returnTo?: string;
}) {
  const [saved, setSaved] = useState(false),
    [saving, setSaving] = useState(false),
    [error, setError] = useState<Error | null>(null);
  const google = p.url && /^(www\.)?google\./.test(new URL(p.url).hostname);
  return (
    <article className="shop-offer">
      <div className="shop-offer-image">
        {p.image ? (
          <Image
            src={p.image}
            unoptimized
            fill
            sizes="(max-width:480px) 100vw, 32vw"
            alt={p.title}
            referrerPolicy="no-referrer"
          />
        ) : (
          <ImageIcon size={34} aria-label="No product image" />
        )}
        <button
          type="button"
          className="shop-save"
          aria-label={saved ? "Product saved" : "Save " + p.title}
          disabled={saving || saved}
          onClick={async () => {
            setSaving(true);
            try {
              await saveProduct(p.id);
              trackGrowth("outfit_saved",p.id);
              setSaved(true);
            } catch (e) {
              setError(e as Error);
            } finally {
              setSaving(false);
            }
          }}
        >
          {saved ? <Check size={17} /> : <Bookmark size={17} />}
        </button>
      </div>
      <p className="shop-merchant">{p.merchant}</p>
      <h3>{p.title}</h3>
      <div className="shop-price">
        <strong>{money(p.priceCents, p.currency)}</strong>{" "}
        {p.oldCents !== null &&
          p.priceCents !== null &&
          p.oldCents > p.priceCents && (
            <del>{money(p.oldCents, p.currency)}</del>
          )}
      </div>
      <p className="shop-details">
        {p.totalCents !== null
          ? "Reported total with delivery " + money(p.totalCents, p.currency)
          : "Product price only"}
        <br />
        {p.delivery || "Delivery unknown"}
        {p.rating !== null && <> · {p.rating}/5</>}
      </p>
      <div className="shop-actions">
        {p.url && (
          <a href={p.url} target="_blank" rel="noopener noreferrer">
            {google
              ? "View on Google Shopping"
              : p.priceCents === null
                ? "View source"
                : "View product"}{" "}
            <ExternalLink size={13} />
          </a>
        )}
        {tryable(p) && (
          <Link href={"/try-on?offer=" + p.id}>
            <Camera size={14} /> Try on
          </Link>
        )}
        {compare && p.compare && (
          <button type="button" disabled={busy} onClick={() => compare(p)}>
            <SlidersHorizontal size={14} /> Compare · 1 credit
          </button>
        )}
      </div>
      <details className="shop-source">
        <summary>Source details</summary>
        {p.match === "exact" ? "Exact match" : "Similar result"} · Google{" "}
        {p.source === "dataforseo" ? "via DataForSEO" : "via SerpApi"}
        <br />
        Checked {new Date(p.checkedAt).toLocaleString()}
        {p.condition && <> · {p.condition}</>}
      </details>
      <Feedback error={error} returnTo={returnTo} />
    </article>
  );
}
