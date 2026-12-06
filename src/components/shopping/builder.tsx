"use client";
import { trackGrowth } from "@/lib/growth/client";
import Image from "next/image";
import { Camera, Search, Sparkles } from "lucide-react";
import { useState } from "react";
import {
  markets,
  money,
  cost,
  occasions,
  type Market,
  type Offer,
  type Plan,
} from "@/lib/shopping/types";
import {
  outfitBoards,
  candidates,
  hasRetailerLink,
  type Board,
} from "@/lib/shopping/outfits";
import { compactImage, request, search } from "./client";
import { Feedback, MarketField, OfferCard } from "./shared";
import "./shopping.css";

export default function Builder({
  stylist = false,
  initialOccasion = "",
  initialDescription = "",
  initialBudget = "150",
  initialMarket = "US",
  initialDate = "",
  embedded = false,
}: {
  stylist?: boolean;
  initialOccasion?: string;
  initialDescription?: string;
  initialBudget?: string;
  initialMarket?: Market;
  initialDate?: string;
  embedded?: boolean;
}) {
  const initial = initialOccasion.replace(/’/g, "'");
  const [event, setEvent] = useState(
      occasions.includes(initial) ? initial : occasions[0],
    ),
    [date, setDate] = useState(initialDate),
    [size, setSize] = useState(""),
    [prefs, setPrefs] = useState(initialDescription);
  const [style, setStyle] = useState(""),
    [budget, setBudget] = useState(initialBudget),
    [market, setMarket] = useState<Market>(initialMarket),
    [file, setFile] = useState<File | null>(null),
    [consent, setConsent] = useState(false);
  const [plan, setPlan] = useState<Plan | null>(null),
    [boards, setBoards] = useState<Board[]>([]),
    [group, setGroup] = useState<Offer[][]>([]),
    [searched, setSearched] = useState(false);
  const [checkedIds, setCheckedIds] = useState<string[]>([]);
  const [busy, setBusy] = useState(false),
    [status, setStatus] = useState(""),
    [error, setError] = useState<Error | null>(null);
  const max = Math.round(Number(budget) * 100),
    cur = markets[market].currency;
  const options = plan ? candidates(plan, group, cur, max, date) : [];
  const unresolved =
    searched && plan
      ? plan.pieces.flatMap((piece, index) => {
          if (options[index]?.length) return [];
          const product = group[index]
            ?.filter(
              (p) =>
                p.compare &&
                !hasRetailerLink(p) &&
                p.category === piece.category &&
                p.currency === cur &&
                !checkedIds.includes(p.id),
            )
            .sort((a, b) => (cost(a) ?? Infinity) - (cost(b) ?? Infinity))[0];
          return product ? [{ index, product, piece: piece.label }] : [];
        })
      : [];
  async function prepare() {
    setBusy(true);
    setStatus("Reading your styling preferences…");
    setError(null);
    setBoards([]);
    setPlan(null);
    setSearched(false);
    try {
      const form = new FormData();
      for (const [k, v] of Object.entries({
        key: crypto.randomUUID(),
        kind: stylist ? "stylist" : "builder",
        market,
        budget,
        description: [prefs, style].filter(Boolean).join(", "),
        event: stylist ? event : "",
        date,
        size,
      }))
        form.set(k, v);
      if (file) {
        if (!consent)
          throw new Error("Confirm permission to analyze this photo.");
        form.set("image", await compactImage(file));
        form.set("consent", "yes");
      }
      const data = await request<{ plan: Plan }>("/api/styling", {
        method: "POST",
        body: form,
      });
      trackGrowth("outfit_builder_used");
      setPlan(data.plan);
    } catch (e) {
      setError(e as Error);
    } finally {
      setBusy(false);
      setStatus("");
    }
  }
  async function build() {
    if (!plan) return;
    setBusy(true);
    setError(null);
    setBoards([]);
    setSearched(false);
    setCheckedIds([]);
    try {
      const groups: Offer[][] = [];
      for (const piece of plan.pieces) {
        const prefix =
          "Finding " +
          piece.label.toLowerCase() +
          " (" +
          (groups.length + 1) +
          " of " +
          plan.pieces.length +
          "). ";
        setStatus(prefix);
        const data = new FormData();
        data.set("mode", "text");
        data.set("query", piece.query);
        data.set("market", market);
        groups.push(
          (await search(data, (message) => setStatus(prefix + message))).offers,
        );
      }
      setGroup(groups);
      setBoards(outfitBoards(plan, groups, cur, max, date));
      setSearched(true);
    } catch (e) {
      setError(e as Error);
    } finally {
      setBusy(false);
      setStatus("");
    }
  }
  async function resolveRetailers() {
    if (!plan || !unresolved.length) return;
    setBusy(true);
    setError(null);
    const groups = group.map((items) => [...items]);
    try {
      for (const { index, product, piece } of unresolved) {
        setStatus("Checking retailer offers for " + piece.toLowerCase() + "…");
        const data = new FormData();
        data.set("mode", "compare");
        data.set("market", product.market);
        data.set("offerId", product.id);
        const found = await search(data, setStatus);
        groups[index].push(...found.offers);
        setCheckedIds((ids) => [...ids, product.id]);
        setGroup(groups.map((items) => [...items]));
        setBoards(outfitBoards(plan, groups, cur, max, date));
      }
    } catch (e) {
      setError(e as Error);
    } finally {
      setBusy(false);
      setStatus("");
    }
  }
  function changePiece(boardIndex: number, pieceIndex: number, id: string) {
    const item = options[pieceIndex].find((o) => o.p.id === id)?.p;
    if (!item) return;
    setBoards((current) =>
      current.map((board, i) => {
        if (i !== boardIndex) return board;
        const items = board.items.map((p, j) => (j === pieceIndex ? item : p)),
          total = items.reduce((sum, p) => sum + cost(p)!, 0);
        return total > max ? board : { ...board, items, total };
      }),
    );
  }
  return (
    <div
      className={
        embedded ? "shop-page acquisition-embed" : "page-shell shop-page"
      }
    >
      {!embedded && (
        <header className="shop-heading">
          <p className="eyebrow">
            {stylist ? "The occasion edit" : "The budget outfit builder"}
          </p>
          <h1>
            {stylist ? (
              <>
                Dress for the <i>occasion.</i>
              </>
            ) : (
              <>
                Make the look <i>yours.</i>
              </>
            )}
          </h1>
          <p>
            {stylist
              ? "Plan an outfit around your event, your taste and your budget."
              : "Bring a screenshot or describe a look. Find real pieces that work together within your budget."}
          </p>
        </header>
      )}
      <div className={embedded ? undefined : "shop-studio"}>
        {!embedded && (
          <div className="shop-studio-photo">
            <Image
              src={
                stylist
                  ? "/editorial/holiday-party.webp"
                  : "/editorial/winter-edit.webp"
              }
              alt={
                stylist
                  ? "A burgundy velvet party look"
                  : "A camel coat styled with a burgundy bag"
              }
              fill
              sizes="(max-width:700px) 100vw, 40vw"
              priority
            />
          </div>
        )}
        <form
          className="shop-panel"
          onChange={() => {
            if (plan) {
              setPlan(null);
              setBoards([]);
              setSearched(false);
            }
          }}
          onSubmit={(e) => {
            e.preventDefault();
            void prepare();
          }}
        >
          <fieldset disabled={busy}>
            <legend>{stylist ? "Your occasion" : "Your inspiration"}</legend>
            {stylist && (
              <div className="shop-field-grid">
                <label>
                  Event
                  <select
                    value={event}
                    onChange={(e) => setEvent(e.target.value)}
                  >
                    {occasions.map((v) => (
                      <option key={v}>{v}</option>
                    ))}
                  </select>
                </label>
                <label>
                  Event date
                  <input
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    type="date"
                    required
                  />
                </label>
              </div>
            )}
            {!stylist && (
              <>
                <label className="shop-file">
                  <span>
                    <Camera size={16} /> Inspiration photo{" "}
                    <small>(optional)</small>
                  </span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                  />
                </label>
                {file && (
                  <label className="shop-check">
                    <input
                      type="checkbox"
                      required
                      checked={consent}
                      onChange={(e) => setConsent(e.target.checked)}
                    />
                    I have permission for Gemini to analyze this photo for
                    clothing ideas.
                  </label>
                )}
              </>
            )}
            <label>
              {stylist ? "Clothing preferences" : "Describe the look"}
              <textarea
                value={prefs}
                onChange={(e) => setPrefs(e.target.value)}
                maxLength={450}
                required={!stylist && !file}
                rows={3}
                placeholder={
                  stylist
                    ? "A comfortable heel, long sleeves…"
                    : "A camel coat, dark knit and burgundy bag…"
                }
              />
            </label>
            <div className="shop-field-grid">
              <label>
                Style preference
                <input
                  value={style}
                  onChange={(e) => setStyle(e.target.value)}
                  maxLength={100}
                  placeholder="Minimal, classic…"
                />
              </label>
              <label>
                Preferred size <small>(optional)</small>
                <input
                  value={size}
                  onChange={(e) => setSize(e.target.value)}
                  maxLength={60}
                  placeholder="e.g. M, US 8"
                />
              </label>
            </div>
            <div className="shop-field-grid">
              <MarketField market={market} change={setMarket} />
              <label>
                Maximum budget · {cur}
                <input
                  type="number"
                  required
                  min="1"
                  max="100000"
                  step="0.01"
                  value={budget}
                  onChange={(e) => setBudget(e.target.value)}
                />
              </label>
            </div>
            <button type="submit" className="button">
              <Sparkles size={16} />
              {busy ? "Working…" : "Create shopping list"}
            </button>
            <p className="shop-hint">
              Included with paid styling plans. Review the search credit total
              before shopping.
            </p>
          </fieldset>
        </form>
      </div>
      <Feedback error={error} />
      {busy && (
        <p role="status" className="shop-status">
          {status}
        </p>
      )}
      {plan && (
        <section className="shop-plan">
          <p className="eyebrow">Your shopping list</p>
          <h2>{plan.name}</h2>
          <ul>
            {plan.pieces.map((piece, i) => (
              <li key={i}>
                <strong>{piece.label}</strong>
                <span>{piece.query}</span>
              </li>
            ))}
          </ul>
          <button
            type="button"
            className="button"
            disabled={busy}
            onClick={() => void build()}
          >
            <Search size={16} />
            Find pieces · up to {plan.pieces.length} search credits
          </button>
          <p className="shop-hint">
            One credit for each new external product search. Cached matches use
            no credit.
          </p>
        </section>
      )}
      {searched && !boards.length && (
        <p className="shop-feedback">
          We couldn’t assemble a complete outfit within {money(max, cur)} from
          the direct retailer offers available.
        </p>
      )}
      {unresolved.length > 0 && (
        <section className="shop-plan">
          <p className="eyebrow">Retailer comparison</p>
          <h2>Find the shop.</h2>
          <p>
            Google returned product listings for these pieces. Check their
            retailers and prices to complete your outfit.
          </p>
          <ul>
            {unresolved.map(({ product, piece }) => (
              <li key={product.id}>
                <strong>{piece}</strong>
                <span>{product.title}</span>
              </li>
            ))}
          </ul>
          <button
            disabled={busy}
            className="button secondary"
            type="button"
            onClick={() => void resolveRetailers()}
          >
            Check retailer offers · {unresolved.length} search{" "}
            {unresolved.length === 1 ? "credit" : "credits"}
          </button>
        </section>
      )}
      {boards.map((board, i) => (
        <section key={board.name} className="shop-board">
          <div className="shop-section-head">
            <p className="eyebrow">{board.name}</p>
            <h2>{money(board.total, cur)}</h2>
            <p>
              Reported prices include delivery when supplied. Confirm taxes,
              sizing and delivery with each retailer.
            </p>
          </div>
          <div className="shop-offers">
            {board.items.map((p, j) => (
              <div key={j}>
                <OfferCard key={p.id} offer={p} />
                <label className="shop-replace">
                  Replace {plan?.pieces[j].label.toLowerCase()}
                  <select
                    value={p.id}
                    onChange={(e) => changePiece(i, j, e.target.value)}
                  >
                    {options[j]
                      .filter(
                        (v) =>
                          board.total - cost(p)! + cost(v.p)! <= max &&
                          !board.items.some(
                            (b, k) => k !== j && b.url === v.p.url,
                          ),
                      )
                      .map((v) => (
                        <option key={v.p.id} value={v.p.id}>
                          {v.p.title} · {money(cost(v.p), cur)}
                        </option>
                      ))}
                  </select>
                </label>
              </div>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
