"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import type { EventLook, OutfitPiece, OutfitSide } from "@/lib/event-looks";
import type { ClosetGarment } from "@/lib/closet/types";
import { markets, type Market } from "@/lib/shopping/types";
import { ApiError, request } from "./client";
import { MarketField } from "./shared";
import CompleteLookPlan from "./CompleteLookPlan";
import MissingPieceLinks from "./MissingPieceLinks";
import "./shopping.css";
import "./complete-look.css";
import "./shop-event-look.css";

type Owned = Record<string, string>;
type Selection = {
  side: OutfitSide | null;
  budget: string;
  market: Market;
  owned: Record<OutfitSide, Owned>;
};
const otherSide = (side: OutfitSide): OutfitSide =>
  side === "men" ? "women" : "men";
const outfitLabel = { men: "Men’s outfit", women: "Women’s outfit" } as const;

function readOwned(
  params: URLSearchParams,
  pieces: readonly OutfitPiece[],
  prefix: string,
): Owned {
  const checked = new Set(params.get(prefix + "owned")?.split(","));
  const matches = new Map(
    (params.get(prefix + "matches") ?? "").split(",").map((pair) => {
      const [piece, garment] = pair.split(":");
      return [piece, garment];
    }),
  );
  const used = new Set<string>();
  const owned: Owned = {};
  for (const piece of pieces) {
    if (!checked.has(piece.id)) continue;
    const garment = matches.get(piece.id);
    if (
      garment &&
      /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(garment) &&
      !used.has(garment)
    ) {
      owned[piece.id] = garment;
      used.add(garment);
    } else {
      owned[piece.id] = "own";
    }
  }
  return owned;
}

function readSelection(look: EventLook, query: string): Selection {
  const params = new URLSearchParams(query);
  const outfit = params.get("outfit");
  const side = outfit === "women" || outfit === "men" ? outfit : null;
  const amount = params.get("budget");
  const market = params.get("market");
  const owned = { women: {}, men: {} };
  if (side) {
    owned[side] = readOwned(params, look.outfits[side], "");
    owned[otherSide(side)] = readOwned(
      params,
      look.outfits[otherSide(side)],
      "other-",
    );
  }
  return {
    side,
    budget:
      amount !== null &&
      /^\d+(\.\d{1,2})?$/.test(amount) &&
      Number(amount) <= 100000
        ? amount
        : "75",
    market:
      market && Object.hasOwn(markets, market) ? (market as Market) : "US",
    owned,
  };
}

function builderUrl(id: string, selection: Selection) {
  const params = new URLSearchParams({ look: id, budget: selection.budget });
  if (selection.market !== "US") params.set("market", selection.market);
  if (selection.side) {
    params.set("outfit", selection.side);
    for (const side of [selection.side, otherSide(selection.side)] as const) {
      const prefix = side === selection.side ? "" : "other-";
      const items = Object.entries(selection.owned[side]);
      if (items.length)
        params.set(prefix + "owned", items.map(([id]) => id).join(","));
      const matches = items.filter(([, value]) => value !== "own");
      if (matches.length)
        params.set(
          prefix + "matches",
          matches.map(([id, value]) => id + ":" + value).join(","),
        );
    }
  }
  return "/builder?" + params;
}

export default function ShopEventLook({
  look,
  initialQuery,
}: {
  look: EventLook;
  initialQuery: string;
}) {
  const [selection, setSelection] = useState(() =>
    readSelection(look, initialQuery),
  );
  const [working, setWorking] = useState(false);
  const [closet, setCloset] = useState<ClosetGarment[]>([]);
  const [closetState, setClosetState] = useState<
    "loading" | "guest" | "ready" | "unavailable" | "offline"
  >("loading");
  const [attempt, setAttempt] = useState(0);
  const { side, market, budget } = selection;
  const pieces = side ? look.outfits[side] : [];
  const owned = side ? selection.owned[side] : {};
  const missing = pieces.filter((piece) => !owned[piece.id]);
  const pinned = pieces
    .filter((piece) => owned[piece.id])
    .map((piece) => {
      const garment = closet.find(
        (item) =>
          item.id === owned[piece.id] &&
          (piece.category === "unknown" || item.category === piece.category),
      );
      return garment || { id: "draft-" + piece.id, name: piece.label };
    });
  const returnTo = builderUrl(look.id, selection);

  useEffect(() => {
    const controller = new AbortController();
    request<{ garments: ClosetGarment[] }>("/api/closet", {
      signal: controller.signal,
    })
      .then(({ garments }) => {
        if (!controller.signal.aborted) {
          setCloset(garments);
          setClosetState("ready");
        }
      })
      .catch((error: Error) => {
        if (!controller.signal.aborted) {
          const status = error instanceof ApiError ? error.status : 0;
          setClosetState(
            status === 401
              ? "guest"
              : status === 503
                ? "offline"
                : "unavailable",
          );
        }
      });
    return () => controller.abort();
  }, [attempt]);

  function change(next: Selection) {
    setSelection(next);
    window.history.replaceState(null, "", builderUrl(look.id, next));
  }
  function mark(piece: OutfitPiece, garment: string) {
    if (!side) return;
    const checked = { ...owned };
    if (garment) checked[piece.id] = garment;
    else delete checked[piece.id];
    change({ ...selection, owned: { ...selection.owned, [side]: checked } });
  }

  return (
    <div className="page-shell shop-page event-shop">
      <div className="event-shop-layout">
        <Image
          className="event-shop-photo"
          src={look.photo.src}
          alt={look.photo.alt}
          width={448}
          height={560}
          sizes="(max-width: 680px) 135px, (max-width: 1080px) 31vw, 350px"
        />
        <header className="event-shop-heading">
          <p className="eyebrow">Shop this look</p>
          <h1>{look.name}</h1>
        </header>
        <fieldset disabled={working} className="event-shop-settings">
          <legend className="event-shop-legend">Choose an outfit</legend>
          <div className="event-shop-choices">
            {(["women", "men"] as const).map((option) => (
              <button
                key={option}
                type="button"
                aria-pressed={side === option}
                onClick={() => change({ ...selection, side: option })}
              >
                {outfitLabel[option]}
              </button>
            ))}
          </div>
          <div className="shop-field-grid" data-shopping-settings>
            <label>
              Maximum budget · {markets[market].currency}
              <input
                type="number"
                min="0"
                max="100000"
                step="0.01"
                inputMode="decimal"
                value={budget}
                onChange={(event) =>
                  change({ ...selection, budget: event.target.value })
                }
              />
            </label>
            <MarketField
              market={market}
              change={(market) => change({ ...selection, market })}
            />
          </div>
          {side && (
            <fieldset className="event-shop-pieces">
              <legend>What do you already own?</legend>
              <p className="shop-hint">
                Check the pieces you have. Your budget covers the rest.
              </p>
              {pieces.map((piece) => {
                const available = closet.filter(
                  (garment) =>
                    (piece.category === "unknown" ||
                      garment.category === piece.category) &&
                    (garment.id === owned[piece.id] ||
                      !Object.values(owned).includes(garment.id)),
                );
                return (
                  <div className="event-shop-piece" key={piece.id}>
                    <label className="event-shop-check">
                      <input
                        type="checkbox"
                        checked={Boolean(owned[piece.id])}
                        aria-label={"I own " + piece.label}
                        onChange={(event) =>
                          mark(piece, event.target.checked ? "own" : "")
                        }
                      />
                      {piece.label}
                    </label>
                    {owned[piece.id] && available.length > 0 && (
                      <label className="event-shop-match">
                        Closet garment for {piece.label}
                        <select
                          value={
                            available.some(
                              (item) => item.id === owned[piece.id],
                            )
                              ? owned[piece.id]
                              : "own"
                          }
                          onChange={(event) => mark(piece, event.target.value)}
                        >
                          <option value="own">
                            Owned, without a closet match
                          </option>
                          {available.map((garment) => (
                            <option key={garment.id} value={garment.id}>
                              {garment.name}
                            </option>
                          ))}
                        </select>
                      </label>
                    )}
                  </div>
                );
              })}
              {closetState === "guest" && (
                <p className="shop-hint">
                  <Link href={"/login?next=" + encodeURIComponent(returnTo)}>
                    Sign in to use saved closet garments
                  </Link>
                </p>
              )}
              {closetState === "unavailable" && (
                <p className="shop-hint">
                  Saved closet garments are unavailable. You can still check
                  what you own.{" "}
                  <button
                    className="complete-text-link"
                    type="button"
                    onClick={() => {
                      setClosetState("loading");
                      setAttempt(attempt + 1);
                    }}
                  >
                    Retry closet
                  </button>
                </p>
              )}
            </fieldset>
          )}
        </fieldset>
      </div>
      {side && closetState === "offline" && missing.length > 0 ? (
        <MissingPieceLinks pieces={missing} budget={budget} market={market} />
      ) : (
        side && (
          <CompleteLookPlan
            initialPlan={{
              name: look.name + " · " + outfitLabel[side],
              pieces: [],
            }}
            selectedPieces={missing}
            enableSave={closetState !== "offline"}
            pinned={pinned}
            initialOffers={[]}
            market={market}
            budget={budget}
            date=""
            guest={closetState !== "ready"}
            disabled={working || closetState === "loading"}
            onWorking={setWorking}
            returnTo={returnTo}
            copy={false}
          />
        )
      )}
    </div>
  );
}
