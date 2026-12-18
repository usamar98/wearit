import { useLocale } from "@/components/Locale";
import Link from "next/link";
import {
  ArrowUpRight,
  Check,
  ChevronDown,
  Plus,
  RefreshCw,
  Trash2,
} from "lucide-react";
import {
  type Draft,
  type Piece,
  kinds,
  usd,
  total,
  swap,
  withBudget,
} from "@/lib/outfits/model";
import { event } from "./library";
import { Tile } from "./Tile";

type Props = { d: Draft; change: (d: Draft) => void };
export function Amount({
  name,
  value,
  set,
}: {
  name: string;
  value: number | null;
  set: (v: number | null) => void;
}) {
  const { t: tr } = useLocale();
  return (
    <label>
      {tr(name)}
      <span className="wb-money">
        <span>$</span>
        <input
          aria-label={tr(name)}
          type="number"
          step=".01"
          min={0}
          max={100000}
          inputMode="decimal"
          placeholder="0.00"
          value={value == null ? "" : value / 100}
          onChange={(e) =>
            set(
              e.target.value === ""
                ? null
                : Math.max(
                    0,
                    Math.min(
                      10000000,
                      Math.round(Number(e.target.value) * 100),
                    ),
                  ),
            )
          }
        />
      </span>
    </label>
  );
}
export function Budget({ d, change }: Props) {
  return (
    <div className="wb-fields">
      <Amount
        name="Total budget"
        value={d.budget || null}
        set={(n) => change({ ...d, budget: n || 0 })}
      />
      <Amount
        name="Tax & shipping buffer"
        value={d.reserve}
        set={(n) => change({ ...d, reserve: n || 0 })}
      />
    </div>
  );
}
export function Details({ d, change }: Props) {
  const { t: tr } = useLocale();
  return (
    <>
      <div className="wb-fields">
        <label>
          {tr("Clothing size")}
          <input
            placeholder={tr("US 6, M…")}
            maxLength={20}
            value={d.size}
            onChange={(e) => change({ ...d, size: e.target.value })}
          />
        </label>
        <label>
          {tr("US shoe size")}
          <input
            maxLength={15}
            value={d.shoeSize}
            placeholder="8"
            onChange={(e) => change({ ...d, shoeSize: e.target.value })}
          />
        </label>
      </div>
      <label>
        {tr("Event date (optional)")}
        <input
          type="date"
          value={d.date}
          onChange={(e) => change({ ...d, date: e.target.value })}
        />
      </label>
      <label className="wb-check">
        <input
          type="checkbox"
          checked={d.flats}
          onChange={(e) => change({ ...d, flats: e.target.checked })}
        />
        {tr("Flat shoes only")}
      </label>
    </>
  );
}
export function Rows({
  d,
  change,
  manual = false,
}: Props & { manual?: boolean }) {
  const { t: tr } = useLocale();
  const set = (i: number, p: Piece) =>
    change({ ...d, pieces: d.pieces.map((row, j) => (i === j ? p : row)) });
  return (
    <div className="wb-items">
      {d.pieces.map(({ item, alternative, owned, kind }, i) => {
        const row = d.pieces[i];
        const editor = (
          <div className="wb-controls">
            <label>
              {tr("Piece name")}
              <input
                maxLength={100}
                value={item.source === "Sample" ? tr(item.name) : item.name}
                onChange={(e) =>
                  set(i, {
                    kind,
                    owned,
                    item: {
                      source: "Manual",
                      name: e.target.value,
                      cents: item.cents,
                    },
                  })
                }
              />
            </label>
            <Amount
              name="Item price"
              value={item.cents}
              set={(n) =>
                set(i, {
                  kind,
                  owned,
                  item: { source: "Manual", name: item.name, cents: n },
                })
              }
            />
            <label>
              {tr("Category")}
              <select
                value={kind}
                onChange={(e) =>
                  set(i, {
                    kind: e.target.value as Piece["kind"],
                    owned,
                    item: {
                      source: "Manual",
                      name: item.name,
                      cents: item.cents,
                    },
                  })
                }
              >
                {kinds.map((k) => (
                  <option value={k} key={k}>
                    {tr(k)}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              className="wb-icon"
              aria-label={tr("Remove {name}", {
                name: item.source === "Sample" ? tr(item.name) : item.name,
              })}
              disabled={d.pieces.length === 1}
              onClick={() =>
                change({ ...d, pieces: d.pieces.filter((_, j) => i !== j) })
              }
            >
              <Trash2 size={17} />
            </button>
          </div>
        );
        const own = (
          <button
            type="button"
            aria-pressed={owned}
            className="wb-link"
            onClick={() => {
              set(i, { ...row, owned: !owned });
              if (!owned) event("owned");
            }}
          >
            {owned ? (
              <>
                <Check size={13} />
                {tr("Owned")}
              </>
            ) : (
              tr("I own this")
            )}
          </button>
        );
        return (
          <div className="wb-piece" key={i}>
            {manual ? (
              <>
                {editor}
                {own}
              </>
            ) : (
              <>
                <div className="wb-row">
                  <Tile item={item} />
                  <div>
                    <div className="wb-split">
                      <strong>
                        {item.source === "Sample"
                          ? tr(item.name)
                          : item.name || tr("Unnamed item")}
                      </strong>
                      <b>{owned ? "$0" : usd(item.cents)}</b>
                    </div>
                    <small>
                      {owned
                        ? tr("From your closet")
                        : item.source === "Retailer"
                          ? [
                              item.merchant,
                              item.size,
                              tr("In stock when checked"),
                            ].join(" · ")
                          : item.source === "Listing"
                            ? item.merchant + " · " + tr("Check size and stock")
                            : tr(item.source + " price")}
                    </small>
                    {!owned && item.url && (
                      <small>
                        {tr("Checked")}{" "}
                        {new Date(item.checked!).toLocaleString("en-US", {
                          dateStyle: "short",
                          timeStyle: "short",
                        })}{" "}
                        ·{" "}
                        {item.shipping == null
                          ? tr("Delivery cost unknown")
                          : usd(item.shipping) + " " + tr("shipping")}
                        {item.arrives
                          ? " · " + tr("Estimated by") + " " + item.arrives
                          : " " + tr("· Check arrival")}
                      </small>
                    )}
                    <div className="wb-inline">
                      {own}
                      {!owned && alternative && (
                        <button
                          type="button"
                          className="wb-link"
                          onClick={() => {
                            set(i, swap(row));
                            event("swap");
                          }}
                        >
                          <RefreshCw size={12} />
                          {tr("Swap for")} {usd(alternative.cents)}
                        </button>
                      )}
                      {!owned && item.url && (
                        <a
                          className="wb-link"
                          href={item.url}
                          rel="noopener noreferrer"
                          target="_blank"
                          onClick={() => event("retailer")}
                        >
                          {item.source === "Retailer"
                            ? tr("Shop")
                            : tr("Check listing")}
                          <ArrowUpRight size={13} />
                        </a>
                      )}
                    </div>
                  </div>
                </div>
                <details
                  className="wb-edit"
                  ref={(el) => {
                    if (
                      el &&
                      item.source === "Manual" &&
                      item.cents === null &&
                      (item.name === "New piece" || item.name === "First piece")
                    )
                      el.open = true;
                  }}
                >
                  <summary>
                    {tr("Edit piece")} <ChevronDown size={13} />
                  </summary>
                  {editor}
                </details>
              </>
            )}
          </div>
        );
      })}
      {d.pieces.length < 8 && (
        <button
          type="button"
          className="wb-small-link"
          onClick={() =>
            change({
              ...d,
              pieces: [
                ...d.pieces,
                {
                  kind: "Other",
                  owned: false,
                  item: { name: "New piece", source: "Manual", cents: null },
                },
              ],
            })
          }
        >
          <Plus size={16} />
          {tr("Add a piece")}
        </button>
      )}
    </div>
  );
}
export function Totals({ d, change }: Props) {
  const { t: tr } = useLocale();
  const { items, remaining, shipping, unknown, missing } = total(d);
  const over = remaining !== null && remaining < 0;
  const adjustable =
    over && withBudget(d).pieces.some((r, i) => r.item !== d.pieces[i].item);
  const keep = over
    ? missing
        .filter(
          (p) => (p.item.cents ?? 0) + (p.item.shipping ?? 0) >= -remaining,
        )
        .sort((a, b) => (a.item.cents ?? 0) - (b.item.cents ?? 0))[0]
    : null;
  return (
    <div className="wb-total" aria-live="polite">
      <div className="wb-split">
        <strong>
          {missing.length} {tr("to buy")}
        </strong>
        <b>{unknown ? tr("Missing prices") : usd(items + shipping)}</b>
      </div>
      <small>
        {usd(items)} {tr("in priced items ·")} {usd(shipping)}{" "}
        {tr("known shipping ·")} {usd(d.reserve)} {tr("set aside")}
      </small>
      <div className="wb-bar">
        <div
          style={{
            width:
              Math.min(
                100,
                (100 * (items + shipping + d.reserve)) / Math.max(1, d.budget),
              ) + "%",
          }}
          className={over ? "over" : ""}
        />
      </div>
      <div className="wb-split">
        <strong className={over ? "over" : ""}>
          {remaining === null
            ? tr("Add missing prices")
            : usd(Math.abs(remaining)) +
              " " +
              tr(over ? "over budget" : "left")}
        </strong>
        {adjustable && (
          <button
            className="wb-link"
            type="button"
            onClick={() => {
              change(withBudget(d));
              event("swap");
            }}
          >
            {tr("Apply cheaper swaps")}
          </button>
        )}
      </div>
      {keep && (
        <small>
          {tr("Have something like “")}
          {keep.item.source === "Sample" ? tr(keep.item.name) : keep.item.name}
          {tr("”? Mark it owned to save")}{" "}
          {usd((keep.item.cents ?? 0) + (keep.item.shipping ?? 0))}.
        </small>
      )}
      {missing.some((p) => p.item.url) && (
        <small>
          {tr(
            "Check tax, stock and delivery with each retailer before purchase.",
          )}
        </small>
      )}
    </div>
  );
}
export function CheckoutOffer({
  buy,
  busy,
  signed,
}: {
  buy: () => void;
  busy: boolean;
  signed: boolean;
}) {
  const { t: tr } = useLocale();
  return (
    <div className="wb-offer">
      <h3>{tr("Compare two more looks")}</h3>
      <p>
        {tr(
          "Get two different options within budget and two AI garment previews. A one-time $7 fee, separate from your clothes. No renewal. Fit and sizing are approximate.",
        )}
      </p>
      {signed ? (
        <button disabled={busy} className="wb-btn" onClick={buy}>
          {tr("Get Look Pass · $7")}
        </button>
      ) : (
        <Link
          href="/login?next=/create%3Fresume%3D1"
          className="wb-small-link"
          onClick={buy}
        >
          {tr("Sign in for a $7 Look Pass →")}
        </Link>
      )}
      <small>
        {tr("See")} <Link href="/refunds">{tr("delivery and refunds")}</Link>.
      </small>
    </div>
  );
}
