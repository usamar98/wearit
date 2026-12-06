"use client";

import Link from "next/link";
import { useState } from "react";
import { Check, Pin, X } from "lucide-react";
import type { ClosetGarment } from "@/lib/closet/types";

export type OwnedPiece = ClosetGarment;
export const categories: Record<OwnedPiece["category"], string> = {
  tops: "Tops & outerwear",
  bottoms: "Bottoms",
  "one-pieces": "Dresses & one-pieces",
  shoes: "Shoes",
  bags: "Bags",
  accessories: "Accessories",
};

export default function CompletePins({
  garments,
  pinned,
  onToggle,
  state,
  onDraft,
  returnTo,
}: {
  garments: OwnedPiece[];
  pinned: OwnedPiece[];
  onToggle: (id: string) => void;
  state: "loading" | "guest" | "ready" | "unavailable";
  onDraft: (name: string) => void;
  returnTo: string;
}) {
  const [draft, setDraft] = useState("");
  const [selection, setSelection] = useState("");
  const available = garments.filter(
    (item) => !pinned.some((pin) => pin.id === item.id),
  );
  const selected = available.find((g) => g.id === selection) || available[0];
  return (
    <section className="complete-pins" aria-label="Owned pieces">
      <h3>
        <Pin size={19} aria-hidden="true" /> From my closet
      </h3>
      <p className="shop-hint">
        Pin what you already own. Each piece adds zero to your shopping total.
      </p>
      {pinned.length > 0 && (
        <ul className="complete-chips">
          {pinned.map((item) => (
            <li key={item.id}>
              <Check size={14} aria-hidden="true" />
              {item.name}
              <button
                type="button"
                aria-label={"Unpin " + item.name}
                onClick={() => onToggle(item.id)}
              >
                <X size={15} />
              </button>
            </li>
          ))}
        </ul>
      )}
      {state === "loading" && (
        <p className="shop-hint" role="status">
          Opening your closet…
        </p>
      )}
      {state === "ready" && (
        <>
          {!!available.length && pinned.length < 12 && (
            <div className="complete-inline">
              <label>
                Owned garment
                <select
                  value={selected?.id || ""}
                  onChange={(e) => setSelection(e.target.value)}
                >
                  {available.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name} · {categories[item.category]}
                    </option>
                  ))}
                </select>
              </label>
              <button
                type="button"
                className="button secondary"
                onClick={() => selected && onToggle(selected.id)}
              >
                Pin garment
              </button>
            </div>
          )}
          {!garments.length && (
            <p className="shop-hint">Your closet is empty.</p>
          )}
          <Link href="/closet" className="complete-text-link">
            Manage my closet
          </Link>
        </>
      )}
      {state === "unavailable" && (
        <p className="shop-hint">
          Your closet is temporarily unavailable. You can still draft your
          shopping list.
        </p>
      )}
      {(state === "guest" || state === "unavailable") && (
        <>
          <p className="shop-hint">
            {state === "guest" && (
              <>
                <Link href={"/login?next=" + encodeURIComponent(returnTo)}>
                  Sign in
                </Link>{" "}
                to use your saved garments.{" "}
              </>
            )}
            You can pin a piece for this visit.
          </p>
          {pinned.length < 12 && (
            <div className="complete-inline">
              <label>
                Piece I own
                <input
                  maxLength={80}
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  placeholder="My black jeans"
                />
              </label>
              <button
                type="button"
                className="button secondary"
                disabled={!draft.trim()}
                onClick={() => {
                  onDraft(draft.trim());
                  setDraft("");
                }}
              >
                Pin piece
              </button>
            </div>
          )}
        </>
      )}
    </section>
  );
}
