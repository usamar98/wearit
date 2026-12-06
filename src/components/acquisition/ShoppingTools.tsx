"use client";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useState } from "react";
import { MarketField } from "@/components/shopping/shared";
import { markets, money, type Market } from "@/lib/shopping/types";
import {
  centsFromInput,
  deliveredPrice,
  pieceQuery,
} from "@/lib/acquisition/planning";
import { trackGrowth } from "@/lib/growth/client";

const Discover = dynamic(() => import("@/components/shopping/discover"));
const features = {
  Coat: {
    shape: ["Belted wrap", "Double-breasted", "Straight-cut"],
    fabric: ["Wool blend", "Cotton twill", "Faux shearling"],
  },
  Bag: {
    shape: ["Structured top handle", "Crescent shoulder", "Slouchy tote"],
    fabric: ["Leather", "Canvas", "Suede"],
  },
  Dress: {
    shape: ["Bias-cut midi", "A-line mini", "Column maxi"],
    fabric: ["Satin", "Cotton poplin", "Velvet"],
  },
  Shoes: {
    shape: ["Square-toe flat", "Slingback heel", "Penny loafer"],
    fabric: ["Suede", "Patent leather", "Canvas"],
  },
} as const;
type Garment = keyof typeof features;
export function DesignerAlternatives() {
  const [market, setMarket] = useState<Market>("US"),
    [garment, setGarment] = useState<Garment>("Coat");
  const [shape, setShape] = useState(0),
    [fabric, setFabric] = useState(0),
    [color, setColor] = useState("Camel"),
    [budget, setBudget] = useState("100");
  const [query, setQuery] = useState("");
  return (
    <div className="shop-page acquisition-embed">
      <h2>Describe the details you like</h2>
      <form
        className="shop-panel acquisition-form"
        onChange={() => setQuery("")}
        onSubmit={(e) => {
          e.preventDefault();
          const cents = centsFromInput(budget);
          if (!cents) return;
          const description = [
            color,
            features[garment].shape[shape],
            features[garment].fabric[fabric],
            garment,
          ]
            .join(" ")
            .toLowerCase();
          setQuery(pieceQuery({ name: description, cents }, market));
          trackGrowth("tool_result");
        }}
      >
        <div className="acquisition-fields">
          <label>
            Item
            <select
              value={garment}
              onChange={(e) => {
                setGarment(e.target.value as Garment);
                setShape(0);
                setFabric(0);
              }}
            >
              {Object.keys(features).map((n) => (
                <option key={n}>{n}</option>
              ))}
            </select>
          </label>
          <label>
            Shape
            <select
              value={shape}
              onChange={(e) => setShape(Number(e.target.value))}
            >
              {features[garment].shape.map((v, i) => (
                <option value={i} key={v}>
                  {v}
                </option>
              ))}
            </select>
          </label>
          <label>
            Material
            <select
              value={fabric}
              onChange={(e) => setFabric(Number(e.target.value))}
            >
              {features[garment].fabric.map((v, i) => (
                <option value={i} key={v}>
                  {v}
                </option>
              ))}
            </select>
          </label>
          <label>
            Color
            <select value={color} onChange={(e) => setColor(e.target.value)}>
              {[
                "Camel",
                "Black",
                "Burgundy",
                "Ivory",
                "Olive",
                "Navy",
                "Silver",
              ].map((n) => (
                <option key={n}>{n}</option>
              ))}
            </select>
          </label>
          <MarketField market={market} change={setMarket} />
          <label>
            Price ceiling · {markets[market].currency}
            <input
              type="number"
              min="0.01"
              max="100000"
              step="0.01"
              value={budget}
              required
              onChange={(e) => setBudget(e.target.value)}
            />
          </label>
        </div>
        <button className="button">Build my search</button>
      </form>
      {query && (
        <div className="acquisition-result">
          <h3>Your alternative search</h3>
          <p>
            Adjust the wording before searching stores. A similar style can come
            from a different brand. Verify any designer or authenticity claim
            with the retailer.
          </p>
          <Discover
            key={query}
            embedded="search"
            initial={query}
            initialMarket={market}
          />
        </div>
      )}
      <p className="acquisition-related">
        <Link href="/find-clothes-from-picture">
          Use a photo as your starting point
        </Link>
      </p>
    </div>
  );
}
type Quote = { name: string; price: string; shipping: string };
const emptyQuote = (): Quote => ({ name: "", price: "", shipping: "" });
export function PriceComparison() {
  const [market, setMarket] = useState<Market>("US");
  const [quotes, setQuotes] = useState<Quote[]>([emptyQuote(), emptyQuote()]);
  const [comparison, setComparison] = useState<string[] | null>(null);
  const currency = markets[market].currency;
  function change(index: number, key: keyof Quote, value: string) {
    setQuotes(
      quotes.map((quote, i) =>
        i === index ? { ...quote, [key]: value } : quote,
      ),
    );
  }
  return (
    <div className="shop-page acquisition-embed">
      <h2>Compare two offers</h2>
      <form
        className="shop-panel acquisition-form"
        onChange={() => setComparison(null)}
        onSubmit={(e) => {
          e.preventDefault();
          const names = quotes.map(
            (q, i) => q.name.trim() || "Offer " + (i + 1),
          );
          const [a, b] = quotes.map((q) => deliveredPrice(q.price, q.shipping));
          const rows = [a, b].map(
            (t, i) =>
              names[i] +
              " · " +
              (t === null
                ? "Shipping needed for a delivered total"
                : money(t, currency) + " including shipping"),
          );
          if (a !== null && b !== null) {
            rows.push(
              a === b
                ? "The delivered prices match."
                : names[a < b ? 0 : 1] +
                    " costs " +
                    money(Math.abs(a - b), currency) +
                    " less including shipping.",
            );
          }
          setComparison(rows);
          trackGrowth("tool_result");
        }}
      >
        <p>
          Enter the retailer’s price and shipping for the same size and color.
          Use zero for confirmed free delivery. Leave unknown shipping blank.
          Add tax separately at checkout.
        </p>
        <MarketField market={market} change={setMarket} />
        <div className="acquisition-quotes">
          {quotes.map((q, i) => (
            <fieldset key={i}>
              <legend>Offer {i + 1}</legend>
              <label>
                Retailer (optional)
                <input
                  maxLength={80}
                  value={q.name}
                  onChange={(e) => change(i, "name", e.target.value)}
                />
              </label>
              <label>
                Item price · {currency}
                <input
                  type="number"
                  required
                  min="0.01"
                  max="100000"
                  step="0.01"
                  value={q.price}
                  onChange={(e) => change(i, "price", e.target.value)}
                />
              </label>
              <label>
                Shipping · {currency}
                <input
                  type="number"
                  min="0"
                  max="100000"
                  step="0.01"
                  value={q.shipping}
                  onChange={(e) => change(i, "shipping", e.target.value)}
                />
              </label>
            </fieldset>
          ))}
        </div>
        <button className="button" type="submit">
          Compare delivered prices
        </button>
      </form>
      {comparison && (
        <div className="acquisition-result" role="status">
          <h3>Your comparison</h3>
          {comparison.map((s, i) => (
            <p key={i}>{s}</p>
          ))}
        </div>
      )}
      <h3>Find retailer offers</h3>
      <Discover key={market} embedded="search" initialMarket={market} />
    </div>
  );
}
