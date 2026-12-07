"use client";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useState } from "react";
import { MarketField } from "@/components/shopping/shared";
import {
  collectionByPath,
  occasionEdits,
  wardrobeEdits,
} from "@/lib/acquisition/looks";
import {
  allocateBudget,
  centsFromInput,
  pieceQuery,
  type Allocation,
  type BudgetPiece,
} from "@/lib/acquisition/planning";
import { markets, money, type Market } from "@/lib/shopping/types";
import { trackGrowth } from "@/lib/growth/client";

const Discover = dynamic(() => import("@/components/shopping/discover"));
const Builder = dynamic(() => import("@/components/shopping/builder"));
type Result = {
  market: Market;
  parts: Allocation[];
  reserve: number;
  title: string;
  owned: string[];
  note?: string;
};
function Amount({
  label,
  value,
  change,
  min = 0,
  max = 100000,
}: {
  label: string;
  value: string;
  change: (value: string) => void;
  min?: number;
  max?: number;
}) {
  return (
    <label>
      {label}
      <input
        type="number"
        min={min}
        max={max}
        step="0.01"
        required
        value={value}
        onChange={(e) => change(e.target.value)}
      />
    </label>
  );
}
function ShoppingList({ result }: { result: Result }) {
  const [selected, setSelected] = useState("");
  const [shareStatus, setShareStatus] = useState("");
  const currency = markets[result.market].currency;
  const summary = [
    result.title,
    ...result.parts.map(
      (p) => p.name + " · " + money(p.cents, currency) + " spending cap",
    ),
    result.reserve
      ? "Shipping and tax reserve · " + money(result.reserve, currency)
      : "",
    result.owned.length ? "From my wardrobe · " + result.owned.join(", ") : "",
    result.note,
  ]
    .filter(Boolean)
    .join("\n");
  async function sharePlan() {
    setShareStatus("");
    try {
      if (navigator.share) {
        await navigator.share({ title: result.title, text: summary });
        return;
      }
      await navigator.clipboard.writeText(summary);
      setShareStatus("Shopping list copied.");
    } catch (error) {
      if (!(error instanceof DOMException && error.name === "AbortError"))
        setShareStatus("Select and copy your shopping list below.");
    }
  }
  return (
    <div className="acquisition-result">
      <h3>{result.title}</h3>
      {result.note && <p>{result.note}</p>}
      {result.parts.length > 0 ? (
        <>
          <p>
            Shopping caps in {currency}. Select a piece to review its search.
          </p>
          <ul>
            {result.parts.map((p) => (
              <li key={p.name}>
                <span>{p.name}</span>
                <strong>{money(p.cents, currency)}</strong>
                {p.cents > 0 && (
                  <button
                    className="acquisition-link"
                    type="button"
                    onClick={() => setSelected(pieceQuery(p, result.market))}
                  >
                    Shop <span className="acquisition-sr">{p.name}</span>
                  </button>
                )}
              </li>
            ))}
          </ul>
          <p>
            Combined spending cap{" "}
            <strong>
              {money(
                result.parts.reduce((sum, p) => sum + p.cents, 0),
                currency,
              )}
            </strong>
            .
            {result.reserve > 0 && (
              <>
                {" "}
                Shipping and tax reserve{" "}
                <strong>{money(result.reserve, currency)}</strong>.
              </>
            )}
          </p>
        </>
      ) : (
        <p>
          You already own every piece in this list. Your entire budget can stay
          unspent.
        </p>
      )}
      {result.owned.length > 0 && (
        <p>From your wardrobe · {result.owned.join(", ")}.</p>
      )}
      <div className="acquisition-share">
        <a
          className="acquisition-link"
          download="wearbrief-outfit-plan.txt"
          href={"data:text/plain;charset=utf-8," + encodeURIComponent(summary)}
        >
          Download plan
        </a>
        <button
          className="acquisition-link"
          type="button"
          onClick={() => void sharePlan()}
        >
          Share shopping list
        </button>
      </div>
      {shareStatus && <p role="status">{shareStatus}</p>}
      {shareStatus.startsWith("Select") && (
        <textarea
          aria-label="Shopping list to copy"
          readOnly
          value={summary}
          rows={5}
          onFocus={(event) => event.currentTarget.select()}
        />
      )}
      {selected && (
        <Discover
          key={selected}
          embedded="search"
          initial={selected}
          initialMarket={result.market}
        />
      )}
    </div>
  );
}
const budgetPieces: BudgetPiece[] = [
  { name: "Jacket", weight: 35 },
  { name: "Shirt", weight: 20 },
  { name: "Trousers", weight: 25 },
  { name: "Shoes", weight: 15 },
  { name: "Accessories", weight: 5 },
];
export function BudgetCalculator() {
  const [market, setMarket] = useState<Market>("US"),
    [budget, setBudget] = useState("150"),
    [reserve, setReserve] = useState("10");
  const [weights, setWeights] = useState(budgetPieces.map((p) => p.weight)),
    [owned, setOwned] = useState<string[]>([]);
  const [result, setResult] = useState<Result | null>(null),
    [error, setError] = useState("");
  const currency = markets[market].currency;
  return (
    <div className="shop-page acquisition-embed">
      <h2>Allocate your outfit budget</h2>
      <form
        className="shop-panel acquisition-form"
        onChange={() => {
          setResult(null);
          setError("");
        }}
        onSubmit={(e) => {
          e.preventDefault();
          const total = centsFromInput(budget),
            hold = centsFromInput(reserve);
          if (total === null || !total || hold === null || hold >= total) {
            setError("Enter a positive budget and a smaller reserve.");
            return;
          }
          const pieces = budgetPieces
            .map((p, i) => ({ ...p, weight: weights[i] }))
            .filter((p) => !owned.includes(p.name));
          setResult({
            market,
            parts: allocateBudget(total, hold, pieces),
            reserve: hold,
            title: "Your category caps",
            owned,
          });
          trackGrowth("outfit_builder_used");
        }}
      >
        <div className="acquisition-fields">
          <MarketField market={market} change={setMarket} />
          <Amount
            label={"Maximum budget · " + currency}
            min={0.01}
            value={budget}
            change={setBudget}
          />
          <Amount
            label={"Shipping and tax reserve · " + currency}
            value={reserve}
            change={setReserve}
          />
        </div>
        <fieldset className="acquisition-weights">
          <legend>What do you need?</legend>
          <p>
            Give a larger share to pieces you want to spend more on. Mark
            anything you already own to remove it from the calculation.
          </p>
          {budgetPieces.map((p, i) => (
            <div key={p.name}>
              <strong>{p.name}</strong>
              <label>
                Weight <span className="acquisition-sr">for {p.name}</span>
                <select
                  value={weights[i]}
                  disabled={owned.includes(p.name)}
                  onChange={(e) =>
                    setWeights(
                      weights.map((v, j) =>
                        j === i ? Number(e.target.value) : v,
                      ),
                    )
                  }
                >
                  {[5, 10, 15, 20, 25, 30, 35, 40, 45, 50].map((w) => (
                    <option key={w} value={w}>
                      {w} shares
                    </option>
                  ))}
                </select>
              </label>
              <label className="acquisition-checkbox">
                <input
                  type="checkbox"
                  checked={owned.includes(p.name)}
                  onChange={(e) =>
                    setOwned(
                      e.target.checked
                        ? [...owned, p.name]
                        : owned.filter((n) => n !== p.name),
                    )
                  }
                />
                Own <span className="acquisition-sr">{p.name}</span>
              </label>
            </div>
          ))}
        </fieldset>
        <button className="button" type="submit">
          Calculate my budget
        </button>
        {error && <p role="alert">{error}</p>}
      </form>
      {result && <ShoppingList result={result} />}
    </div>
  );
}

export function LookPlanner({ path }: { path: string }) {
  const under =
    path === "/outfits/under-100"
      ? 100
      : path === "/outfits/under-150"
        ? 150
        : null;
  const isStylist =
    path === "/ai-fashion-stylist" || path.startsWith("/occasions/");
  const options = isStylist ? occasionEdits : wardrobeEdits;
  const [collectionIndex, setCollectionIndex] = useState(0);
  const fixed = collectionByPath[path];
  const collection = fixed || options[collectionIndex];
  const [lookIndex, setLookIndex] = useState(0),
    [market, setMarket] = useState<Market>("US"),
    [budget, setBudget] = useState(under ? (under - 0.01).toFixed(2) : "150");
  const [owned, setOwned] = useState<string[]>([]),
    [date, setDate] = useState(""),
    [result, setResult] = useState<Result | null>(null),
    [advanced, setAdvanced] = useState(false);
  const look = collection.looks[lookIndex],
    currency = markets[market].currency;
  const [error, setError] = useState("");
  return (
    <div className="shop-page acquisition-embed">
      <h2>
        {isStylist
          ? "Plan a look for your event"
          : under
            ? "Build within your limit"
            : "Build a shopping list"}
      </h2>
      <form
        className="shop-panel acquisition-form"
        onChange={() => {
          setResult(null);
          setAdvanced(false);
          setError("");
        }}
        onSubmit={(e) => {
          e.preventDefault();
          const total = centsFromInput(budget);
          if (total === null || total < 1 || (under && total >= under * 100)) {
            setError("Enter a positive budget within this edit’s limit.");
            return;
          }
          setResult({
            market,
            parts: allocateBudget(
              total,
              0,
              look.pieces.filter((p) => !owned.includes(p.name)),
            ),
            reserve: 0,
            owned,
            title: look.name,
            note: look.note,
          });
          trackGrowth("outfit_builder_used");
        }}
      >
        <p>
          Start with a WearBrief editorial outfit. Choose the pieces you need to
          see individual spending caps.
        </p>
        <div className="acquisition-fields">
          {!fixed && (
            <label>
              {isStylist ? "Occasion" : "Outfit style"}
              <select
                value={collectionIndex}
                onChange={(e) => {
                  setCollectionIndex(Number(e.target.value));
                  setLookIndex(0);
                  setOwned([]);
                }}
              >
                {options.map((v, i) => (
                  <option key={v.name} value={i}>
                    {v.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label>
            Look preference
            <select
              value={lookIndex}
              onChange={(e) => {
                setLookIndex(Number(e.target.value));
                setOwned([]);
              }}
            >
              {collection.looks.map((l, i) => (
                <option key={l.name} value={i}>
                  {l.name}
                </option>
              ))}
            </select>
          </label>
          <MarketField market={market} change={setMarket} />
          <Amount
            label={"Maximum outfit budget · " + currency}
            min={0.01}
            max={under ? under - 0.01 : 100000}
            value={budget}
            change={setBudget}
          />
          {isStylist && (
            <label>
              Event date (optional)
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
              />
            </label>
          )}
        </div>
        <fieldset className="acquisition-owned">
          <legend>Already in your wardrobe</legend>
          {look.pieces.map((p) => (
            <label key={p.name} className="acquisition-checkbox">
              <input
                type="checkbox"
                checked={owned.includes(p.name)}
                onChange={(e) =>
                  setOwned(
                    e.target.checked
                      ? [...owned, p.name]
                      : owned.filter((n) => n !== p.name),
                  )
                }
              />
              {p.name}
            </label>
          ))}
        </fieldset>
        <button className="button" type="submit">
          Build my outfit plan
        </button>
        {error && <p role="alert">{error}</p>}
      </form>
      {result && (
        <>
          <ShoppingList result={result} />
          <div className="acquisition-next">
            <h3>Personalize this look with AI</h3>
            <p>
              Paid styling plans include AI shopping lists. You can review the
              credit cost before searching for pieces.
            </p>
            <button
              className="acquisition-link"
              type="button"
              aria-expanded={advanced}
              onClick={() => setAdvanced(!advanced)}
            >
              {advanced ? "Close styling form" : "Customize with AI"}
            </button>
            {advanced && (
              <Builder
                embedded
                stylist={isStylist}
                initialOccasion={collection.occasion}
                initialMarket={market}
                initialBudget={budget}
                initialDate={date}
                initialDescription={
                  look.name +
                  ". " +
                  (result.parts.length
                    ? "Shopping for " +
                      result.parts
                        .map(
                          (p) => p.name + " up to " + money(p.cents, currency),
                        )
                        .join(", ") +
                      ". "
                    : "") +
                  (owned.length
                    ? "Already own " + owned.join(", ") + ". "
                    : "") +
                  look.note
                }
              />
            )}
          </div>
          <p className="acquisition-related">
            <Link href="/saved">Open saved looks</Link> ·{" "}
            <Link href="/virtual-try-on">Try on a garment</Link>
          </p>
        </>
      )}
    </div>
  );
}
