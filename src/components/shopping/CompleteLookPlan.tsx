"use client";

import { useRef, useState } from "react";
import { Plus, Search, X } from "lucide-react";
import {
  candidates,
  hasRetailerLink,
  outfitBoards,
} from "@/lib/shopping/outfits";
import {
  cost,
  markets,
  money,
  type Market,
  type Offer,
  type Plan,
} from "@/lib/shopping/types";
import { ApiError, search } from "./client";
import { Feedback, OfferCard } from "./shared";
import CompleteSave from "./CompleteSave";
import { categories, type OwnedPiece } from "./CompletePins";
import type { OutfitPiece } from "@/lib/event-looks";

type Slot = Plan["pieces"][number] & { id: string; coveredBy: string };
type Lookup = { mode: "text" | "compare"; value: string; label: string };
const lookupKey = (market: Market, lookup: Lookup) =>
  JSON.stringify([market, lookup.mode, lookup.value.trim().toLowerCase()]);

export default function CompleteLookPlan({
  initialPlan,
  initialOffers,
  pinned,
  market,
  budget,
  date,
  guest,
  onWorking,
  disabled,
  returnTo,
  copy,
  selectedPieces,
  enableSave = true,
}: {
  initialPlan: Plan;
  pinned: Pick<OwnedPiece, "id" | "name">[];
  market: Market;
  budget: string;
  date: string;
  initialOffers: Offer[];
  guest: boolean;
  onWorking: (value: boolean) => void;
  disabled: boolean;
  returnTo: string;
  copy: boolean;
  selectedPieces?: readonly OutfitPiece[];
  enableSave?: boolean;
}) {
  const [slots, setSlots] = useState<Slot[]>(() =>
    initialPlan.pieces.map((piece, i) => ({
      ...piece,
      id: String(i),
      coveredBy: "",
    })),
  );
  const [results, setResults] = useState<Record<string, Offer[]>>(() => {
    const restored: Record<string, Offer[]> = {};
    for (const offer of initialOffers) {
      const key = lookupKey(offer.market, {
        mode: "text",
        value: offer.title.slice(0, 300),
        label: offer.title,
      });
      (restored[key] ??= []).push(offer);
    }
    return restored;
  });
  const [swaps, setSwaps] = useState<Record<string, string[]>>({});
  const [status, setStatus] = useState("");
  const [error, setError] = useState<Error | null>(null);
  const [failedLookup, setFailedLookup] = useState("");
  const keys = useRef(new Map<string, string>());
  const active = useRef(false);
  const currency = markets[market].currency;
  const maximum = Math.round(Number(budget) * 100);
  const validBudget =
    !!budget.trim() &&
    /^\d+(\.\d{1,2})?$/.test(budget) &&
    Number.isSafeInteger(maximum) &&
    maximum >= 0 &&
    maximum <= 10_000_000;
  const garmentIds = pinned.map((item) => item.id);
  const editableSlots = selectedPieces ? [] : slots;
  const missing =
    selectedPieces ??
    slots.filter((slot) => !garmentIds.includes(slot.coveredBy));
  const plan: Plan = { name: initialPlan.name, pieces: [...missing] };
  const lookups: Lookup[] = missing.map((slot) => ({
    mode: "text",
    value: slot.query.trim(),
    label: slot.label || "piece",
  }));
  const pending = [
    ...new Map(
      lookups.map((lookup) => [lookupKey(market, lookup), lookup]),
    ).entries(),
  ]
    .filter(([key]) => !results[key])
    .map(([, lookup]) => lookup);
  const groups = lookups.map((lookup) => {
    const found = results[lookupKey(market, lookup)] || [];
    return found.flatMap((offer) => [
      offer,
      ...(results[
        lookupKey(market, { mode: "compare", value: offer.id, label: "" })
      ] || []),
    ]);
  });
  const searched = !!missing.length && pending.length === 0;
  const options = searched
    ? candidates(plan, groups, currency, maximum, date)
    : [];
  const comparisons: Lookup[] = [];
  if (searched && validBudget && maximum > 0)
    missing.forEach((piece, i) => {
      if (options[i]?.length) return;
      const product = groups[i]
        .filter(
          (p) =>
            p.compare &&
            !hasRetailerLink(p) &&
            (piece.category === "unknown" || p.category === piece.category) &&
            p.currency === currency &&
            !results[
              lookupKey(market, { mode: "compare", value: p.id, label: "" })
            ],
        )
        .sort((a, b) => (cost(a) ?? Infinity) - (cost(b) ?? Infinity))[0];
      if (product && !comparisons.some((item) => item.value === product.id))
        comparisons.push({
          mode: "compare",
          value: product.id,
          label: piece.label || product.title,
        });
    });
  const boards = !validBudget
    ? []
    : searched
      ? outfitBoards(plan, groups, currency, maximum, date)
      : !missing.length && pinned.length
        ? [{ name: "All from your closet", items: [] as Offer[], total: 0 }]
        : [];
  function update(id: string, change: Partial<Slot>) {
    setError(null);
    setSlots((current) =>
      current.map((slot) => (slot.id === id ? { ...slot, ...change } : slot)),
    );
  }
  async function find(lookups: Lookup[]) {
    if (active.current) return;
    active.current = true;
    onWorking(true);
    setError(null);
    let currentKey: string | undefined;
    try {
      for (const [index, lookup] of lookups.entries()) {
        const prefix =
          "Finding " +
          lookup.label +
          " (" +
          (index + 1) +
          " of " +
          lookups.length +
          "). ";
        setStatus(prefix);
        const id = lookupKey(market, lookup);
        currentKey = id;
        const key = keys.current.get(id) || crypto.randomUUID();
        keys.current.set(id, key);
        const form = new FormData();
        form.set("mode", lookup.mode);
        form.set("market", market);
        form.set(lookup.mode === "text" ? "query" : "offerId", lookup.value);
        form.set("key", key);
        const { offers } = await search(form, (message) =>
          setStatus(prefix + message),
        );
        setResults((current) => ({ ...current, [id]: offers }));
      }
    } catch (e) {
      if (currentKey && e instanceof ApiError && e.retryWithNewKey)
        keys.current.delete(currentKey);
      setFailedLookup(currentKey ?? "");
      setError(e as Error);
    } finally {
      setStatus("");
      onWorking(false);
      active.current = false;
    }
  }
  return (
    <section className="complete-plan" aria-label="Complete My Look plan">
      <fieldset disabled={disabled} className="shop-panel">
        <legend>
          {selectedPieces ? "Your shopping list" : "Missing pieces"}
        </legend>
        {!selectedPieces && (
          <p className="shop-hint">
            Add up to four pieces to shop. Use a pinned garment to cover a
            specific piece.
          </p>
        )}
        {editableSlots.map((slot, index) => {
          const covered = garmentIds.includes(slot.coveredBy);
          return (
            <div className="complete-slot" key={slot.id}>
              <div className="complete-slot-head">
                <strong>{slot.label || "Piece " + (index + 1)}</strong>
                <button
                  aria-label={"Remove piece " + (index + 1)}
                  type="button"
                  onClick={() => {
                    setError(null);
                    setSlots((current) =>
                      current.filter((item) => item.id !== slot.id),
                    );
                  }}
                >
                  <X size={17} />
                </button>
              </div>
              <div className="shop-field-grid">
                <label>
                  Search for piece {index + 1}
                  <input
                    value={slot.query}
                    maxLength={300}
                    placeholder="e.g. black leather loafers"
                    disabled={covered}
                    onChange={(e) => update(slot.id, { query: e.target.value })}
                  />
                </label>
                <label>
                  Category for piece {index + 1}
                  <select
                    value={slot.category}
                    disabled={covered}
                    onChange={(e) =>
                      update(slot.id, {
                        category: e.target.value as Slot["category"],
                      })
                    }
                  >
                    <option value="unknown">Any category</option>
                    {Object.entries(categories).map(([key, label]) => (
                      <option key={key} value={key}>
                        {label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              {!!pinned.length && (
                <label>
                  Source for piece {index + 1}
                  <select
                    value={covered ? slot.coveredBy : ""}
                    onChange={(e) =>
                      update(slot.id, { coveredBy: e.target.value })
                    }
                  >
                    <option value="">Shop for this piece</option>
                    {pinned
                      .filter(
                        (p) =>
                          !slots.some(
                            (other) =>
                              other.id !== slot.id && other.coveredBy === p.id,
                          ),
                      )
                      .map((p) => (
                        <option key={p.id} value={p.id}>
                          Use {p.name} · {money(0, currency)}
                        </option>
                      ))}
                  </select>
                </label>
              )}
            </div>
          );
        })}
        {!selectedPieces && slots.length < 4 && (
          <button
            className="button secondary complete-add"
            type="button"
            onClick={() =>
              setSlots((current) => [
                ...current,
                {
                  id: crypto.randomUUID(),
                  query: "",
                  label: "",
                  category: "unknown",
                  coveredBy: "",
                },
              ])
            }
          >
            <Plus size={16} />
            Add missing piece
          </button>
        )}
        <div className="complete-summary" aria-live="polite">
          <strong>
            {pinned.length} {selectedPieces ? "owned" : "pinned"} ·{" "}
            {missing.length} to shop
          </strong>
          {validBudget && (
            <span>
              Budget {money(maximum, currency)} {currency}
              {date && " · Needed by " + date}
            </span>
          )}
        </div>
        {!validBudget && (
          <p className="shop-hint">
            Enter a budget from 0 to 100,000 with up to two decimal places.
          </p>
        )}
        {!!missing.length && maximum === 0 && (
          <p className="shop-hint">
            Add a positive shopping budget, or cover these pieces from your
            closet.
          </p>
        )}
        {!!pending.length && (
          <button
            className="button"
            type="button"
            disabled={
              !validBudget ||
              maximum <= 0 ||
              missing.some((slot) => slot.query.trim().length < 2)
            }
            onClick={() => void find(pending)}
          >
            <Search size={16} />
            Find missing pieces · up to {pending.length} search{" "}
            {pending.length === 1 ? "credit" : "credits"}
          </button>
        )}
        {!!pending.length && (
          <p className="shop-hint">
            New external searches use one credit each. Pinned garments and
            cached results use zero.
          </p>
        )}
        {!!comparisons.length && (
          <div className="complete-compare">
            <p>
              Check retailer prices for{" "}
              {comparisons.map((item) => item.label).join(", ")}.
            </p>
            <button
              type="button"
              className="button secondary"
              onClick={() => void find(comparisons)}
            >
              Check retailer offers · up to {comparisons.length} search{" "}
              {comparisons.length === 1 ? "credit" : "credits"}
            </button>
          </div>
        )}
      </fieldset>
      {status && (
        <p className="shop-status" role="status">
          {status}
        </p>
      )}
      <Feedback
        error={
          !selectedPieces ||
          [...pending, ...comparisons].some(
            (lookup) => lookupKey(market, lookup) === failedLookup,
          )
            ? error
            : null
        }
        returnTo={returnTo}
      />
      {searched && validBudget && !boards.length && (
        <p className="shop-feedback" role="status">
          We couldn’t find a complete set of retailer offers within{" "}
          {money(maximum, currency)}. Adjust the budget or change a missing
          piece.
        </p>
      )}
      {boards.map((board) => {
        const signature = JSON.stringify([
          market,
          maximum,
          date,
          missing.map((slot) => [slot.id, slot.query, slot.category]),
          board.name,
          board.items.map((p) => p.id),
        ]);
        const items = board.items.map(
          (item, i) =>
            options[i]?.find((v) => v.p.id === swaps[signature]?.[i])?.p ||
            item,
        );
        const total = items.reduce((sum, p) => sum + cost(p)!, 0);
        return (
          <article className="shop-board complete-board" key={board.name}>
            <header className="shop-section-head">
              <p className="eyebrow">{board.name}</p>
              <h2>
                {money(total, currency)} <small>{currency}</small>
              </h2>
              <p>
                {money(maximum - total, currency)} left in your budget
                {date && " · Needed by " + date}
              </p>
            </header>
            {!!pinned.length && (
              <ul
                aria-label="Pinned outfit pieces"
                className="complete-board-pins"
              >
                {pinned.map((item) => (
                  <li key={item.id}>
                    {item.name}
                    <span>Owned · {money(0, currency)}</span>
                  </li>
                ))}
              </ul>
            )}
            {!!items.length && (
              <>
                <div className="shop-offers">
                  {items.map((p, j) => (
                    <div key={missing[j].id}>
                      <OfferCard key={p.id} offer={p} returnTo={returnTo} />
                      <label className="shop-replace">
                        Replace {missing[j].label || missing[j].query}
                        <select
                          value={p.id}
                          disabled={disabled}
                          onChange={(e) =>
                            setSwaps((current) => ({
                              ...current,
                              [signature]: items.map((item, i) =>
                                i === j ? e.target.value : item.id,
                              ),
                            }))
                          }
                        >
                          {options[j]
                            .filter(
                              (v) =>
                                total - cost(p)! + cost(v.p)! <= maximum &&
                                !items.some(
                                  (other, i) =>
                                    i !== j && other.url === v.p.url,
                                ),
                            )
                            .map((v) => (
                              <option key={v.p.id} value={v.p.id}>
                                {v.p.title} · {money(cost(v.p), currency)}
                              </option>
                            ))}
                        </select>
                      </label>
                    </div>
                  ))}
                </div>
                <p className="shop-hint">
                  Prices include reported delivery where available. Confirm the
                  final total and arrival date with each retailer.
                </p>
              </>
            )}
            {enableSave &&
              (selectedPieces &&
              !guest &&
              garmentIds.some((id) => id.startsWith("draft-")) ? (
                <p className="shop-hint">
                  To save the outfit, match each owned piece to a saved closet
                  garment above.
                </p>
              ) : (
                <CompleteSave
                  key={initialPlan.name}
                  name={initialPlan.name}
                  market={market}
                  budgetCents={maximum}
                  garmentIds={garmentIds}
                  offerIds={items.map((item) => item.id)}
                  guest={guest}
                  returnTo={returnTo}
                  copy={copy}
                />
              ))}
          </article>
        );
      })}
    </section>
  );
}
