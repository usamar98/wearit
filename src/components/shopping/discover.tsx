"use client";
import { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { PiecePicker } from "./PiecePicker";
import { Camera, History, Link2, Search, Sparkles } from "lucide-react";
import { editorialStories } from "@/lib/editorial";
import {
  cost,
  markets,
  sortOffers,
  queryLimit,
  type Market,
  type Offer,
  type Plan,
  type SearchResult,
} from "@/lib/shopping/types";
import {
  ApiError,
  compactImage,
  request,
  search,
  waitForSearch,
  type Crop,
} from "./client";
import { Feedback, MarketField, OfferCard } from "./shared";
import { ImageInput } from "@/components/acquisition/ImageInput";
import "./shopping.css";

const modes = [
  { id: "text", label: "Text search", Icon: Search },
  { id: "image", label: "Screenshot", Icon: Camera },
  { id: "link", label: "Product link", Icon: Link2 },
  { id: "natural", label: "Ask the stylist", Icon: Sparkles },
];
type HistoryItem = {
  id: string;
  label: string;
  status: string;
  created_at: string;
};
export default function Discover({
  initial = "",
  initialMode = "text",
  exactEnabled = false,
  embedded,
  initialMarket = "US",
}: {
  initial?: string;
  initialMode?: string;
  exactEnabled?: boolean;
  embedded?: "picture" | "screenshot" | "search";
  initialMarket?: Market;
}) {
  const [mode, setMode] = useState(
      modes.some((m) => m.id === initialMode) ? initialMode : "text",
    ),
    [query, setQuery] = useState(initial),
    [market, setMarket] = useState<Market>(initialMarket);
  const [file, setFile] = useState<File | null>(null),
    [consent, setConsent] = useState(false),
    [exact, setExact] = useState(false);
  const [crop, setCrop] = useState<Crop>("all");
  const [piece, setPiece] = useState<File | null>(null);
  const [result, setResult] = useState<SearchResult | null>(null),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState(""),
    [error, setError] = useState<Error | null>(null);
  const [order, setOrder] = useState("relevance"),
    [merchant, setMerchant] = useState(""),
    [brand, setBrand] = useState(""),
    [budget, setBudget] = useState(""),
    [category, setCategory] = useState(""),
    [condition, setCondition] = useState("");
  const [history, setHistory] = useState<HistoryItem[] | null>(null),
    [linkHelp, setLinkHelp] = useState("");
  async function run(
    work: () => Promise<SearchResult>,
    queryToFilter?: string,
  ) {
    setBusy(true);
    setMessage("Searching for matches…");
    setError(null);
    setLinkHelp("");
    try {
      const next = await work();
      setResult(next);
      setMerchant("");
      setBrand("");
      setCategory("");
      setCondition("");
      setOrder("relevance");
      if (queryToFilter !== undefined)
        setBudget(String(queryLimit(queryToFilter, market) ?? ""));
      if (history) setHistory(null);
    } catch (e) {
      setError(e as Error);
    } finally {
      setBusy(false);
      setMessage("");
    }
  }
  async function searchNow() {
    if (mode === "link") {
      let url: URL;
      try {
        url = new URL(query);
        if (url.protocol !== "https:" || !url.hostname.includes("."))
          throw new Error();
      } catch {
        setError(
          new Error("Paste the full HTTPS link to the retailer product."),
        );
        return;
      }
      setBusy(true);
      setStatusForLink();
      try {
        const result = await request<{ title: string | null }>(
          "/api/shopping/link",
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ url: url.href }),
          },
        );
        if (result.title) {
          setMode("text");
          setQuery(result.title);
          setLinkHelp(
            "Review the product name before searching for comparable pieces.",
          );
          return;
        }
      } catch (e) {
        if (!(e instanceof ApiError && [401, 503].includes(e.status))) {
          setError(e as Error);
          return;
        }
      } finally {
        setBusy(false);
        setMessage("");
      }
      setLinkHelp(
        "Add a screenshot of the garment from " +
          url.hostname +
          " to find comparable items.",
      );
      setMode("image");
      setQuery("");
      return;
    }
    return run(
      async () => {
        const form = new FormData();
        form.set("mode", mode === "image" ? "image" : "text");
        form.set("market", market);
        if (mode === "image") {
          if (!file || !consent)
            throw new Error("Choose a screenshot and confirm permission.");
          form.set(
            "image",
            embedded ? file : (piece ?? (await compactImage(file, crop))),
          );
          form.set("consent", "yes");
          form.set("exact", String(exact));
        } else if (mode === "natural") {
          const data = new FormData();
          for (const [k, v] of Object.entries({
            kind: "natural",
            key: crypto.randomUUID(),
            market,
            budget: String(queryLimit(query, market) ?? 150),
            description: query,
            event: "",
            date: "",
            size: "",
          }))
            data.set(k, v);
          const { plan } = await request<{ plan: Plan }>("/api/styling", {
            method: "POST",
            body: data,
          });
          form.set("query", plan.pieces[0].query);
        } else form.set("query", query);
        return search(form, setMessage);
      },
      mode === "image" ? "" : query,
    );
  }
  function setStatusForLink() {
    setMessage("Checking your previously discovered product links…");
    setError(null);
  }
  function compare(offer: Offer) {
    void run(() => {
      const f = new FormData();
      f.set("mode", "compare");
      f.set("market", offer.market);
      f.set("offerId", offer.id);
      return search(f, setMessage);
    });
  }
  const all = result?.offers ?? [],
    currency = all[0]?.market
      ? markets[all[0].market].currency
      : markets[market].currency;
  const offers = sortOffers(
    all.filter(
      (p) =>
        (!merchant || merchant === p.merchant) &&
        (!brand || brand === p.brand) &&
        (!category || category === p.category) &&
        (!condition || p.condition === condition) &&
        (!budget ||
          (p.currency === currency &&
            cost(p) !== null &&
            cost(p)! <= Number(budget) * 100)),
    ),
    order,
  );
  function values(field: "brand" | "category" | "condition" | "merchant") {
    return [
      ...new Set(
        all.map((p) => p[field]).filter((v): v is string => v !== null),
      ),
    ].sort();
  }
  return (
    <div
      className={
        embedded ? "shop-page acquisition-embed" : "page-shell shop-page"
      }
    >
      {!embedded && (
        <header className="shop-heading">
          <p className="eyebrow">Fashion discovery</p>
          <h1>
            Find your next <i>favorite.</i>
          </h1>
          <p>
            Search clothing across supported online stores, compare reported
            prices and try a piece on.
          </p>
        </header>
      )}
      <section className="shop-panel" aria-label="Search clothing">
        {!embedded && (
          <div className="shop-tabs">
            {modes.map(({ id, label, Icon }) => (
              <button
                key={id}
                type="button"
                aria-pressed={mode === id}
                disabled={busy}
                onClick={() => {
                  setMode(id);
                  setQuery("");
                  setError(null);
                  setLinkHelp("");
                }}
              >
                <Icon size={16} />
                {label}
              </button>
            ))}
          </div>
        )}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void searchNow();
          }}
        >
          {mode === "image" ? (
            <>
              {embedded === "picture" || embedded === "screenshot" ? (
                <ImageInput
                  variant={embedded}
                  prepared={(next) => {
                    setFile(next);
                    setConsent(false);
                    setError(null);
                  }}
                />
              ) : (
                <>
                  <label className="shop-file">
                    Inspiration screenshot
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      required
                      onChange={(e) => {
                        setFile(e.target.files?.[0] ?? null);
                        setPiece(null);
                        setConsent(false);
                      }}
                    />
                  </label>
                  {file && (
                    <label className="shop-crop">
                      Search this area
                      <select
                        value={crop}
                        onChange={(e) => {
                          setCrop(e.target.value as Crop);
                          setPiece(null);
                          setConsent(false);
                        }}
                      >
                        <option value="all">Whole screenshot</option>
                        <option value="top">Upper section</option>
                        <option value="center">Middle section</option>
                        <option value="bottom">Lower section</option>
                      </select>
                    </label>
                  )}
                  {file && (
                    <PiecePicker
                      key={crop}
                      file={file}
                      onChange={(value) => {
                        setPiece(value);
                        setConsent(false);
                      }}
                    />
                  )}
                </>
              )}
              <label className="shop-check">
                <input
                  type="checkbox"
                  checked={consent}
                  required
                  onChange={(e) => setConsent(e.target.checked)}
                />
                I have permission to send this screenshot to the search provider
                and Google Lens.
              </label>
              {exactEnabled && (
                <label className="shop-check">
                  <input
                    type="checkbox"
                    checked={exact}
                    onChange={(e) => setExact(e.target.checked)}
                  />
                  Exact image matches only
                </label>
              )}
            </>
          ) : (
            <label>
              {mode === "link"
                ? "Retailer product URL"
                : mode === "natural"
                  ? "Describe what you want to wear"
                  : "Search for a piece"}
              <input
                type={mode === "link" ? "url" : "search"}
                required
                minLength={2}
                maxLength={mode === "link" ? 2000 : 300}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={
                  mode === "link"
                    ? "https://…"
                    : mode === "natural"
                      ? "An elegant winter wedding look under $200"
                      : "Try “burgundy velvet dress”"
                }
              />
            </label>
          )}
          {linkHelp && <p role="status">{linkHelp}</p>}
          <div className="shop-form-footer">
            <MarketField market={market} change={setMarket} />
            <button
              className="button"
              disabled={
                busy || (Boolean(embedded) && mode === "image" && !file)
              }
              type="submit"
            >
              {mode === "link" ? <Link2 size={16} /> : <Search size={16} />}{" "}
              {busy
                ? "Searching…"
                : mode === "link"
                  ? "Check product link"
                  : "Search · 1 credit"}
            </button>
          </div>
          <p className="shop-hint">
            {mode === "link"
              ? "Use a product screenshot when a retailer does not supply product data."
              : mode === "natural"
                ? "Styling membership required. One shopping credit per external search."
                : "Sign in to search. One credit per new provider search. Reopening a result or using its cached matches is free."}
          </p>
        </form>
      </section>
      <Feedback error={error} />
      {busy && (
        <p role="status" className="shop-status">
          {message}
        </p>
      )}
      {!embedded && (
        <button
          className="shop-history-toggle"
          type="button"
          disabled={busy}
          onClick={async () => {
            if (history) {
              setHistory(null);
              return;
            }
            try {
              setHistory(
                (await request<{ history: HistoryItem[] }>("/api/shopping"))
                  .history,
              );
              setError(null);
            } catch (e) {
              setError(e as Error);
            }
          }}
        >
          <History size={16} /> Search history
        </button>
      )}
      {history && (
        <div className="shop-history">
          {history.length === 0
            ? "Your previous searches will appear here."
            : history.map((h) => (
                <button
                  disabled={busy}
                  key={h.id}
                  onClick={() =>
                    void run(async () =>
                      waitForSearch(
                        await request<SearchResult>("/api/shopping?id=" + h.id),
                        setMessage,
                      ),
                    )
                  }
                >
                  {h.label}
                  <small>
                    {new Date(h.created_at).toLocaleDateString()} · {h.status}
                  </small>
                </button>
              ))}
        </div>
      )}
      {result ? (
        <section>
          <div className="shop-section-head">
            <p className="eyebrow">Shopping results</p>
            <h2>{result.label}</h2>
          </div>
          {all.length > 0 && (
            <div className="shop-filters">
              <label>
                Sort by
                <select
                  value={order}
                  onChange={(e) => setOrder(e.target.value)}
                >
                  <option value="relevance">Relevance</option>
                  <option value="asc">Price, low to high</option>
                  <option value="desc">Price, high to low</option>
                </select>
              </label>
              {(
                [
                  { field: "merchant", value: merchant, set: setMerchant },
                  { field: "brand", value: brand, set: setBrand },
                  { field: "category", value: category, set: setCategory },
                  { field: "condition", value: condition, set: setCondition },
                ] as const
              ).map(
                ({ field, value, set }) =>
                  values(field).length > 0 && (
                    <label key={field}>
                      {field}
                      <select
                        value={value}
                        onChange={(e) => set(e.target.value)}
                      >
                        <option value="">All</option>
                        {values(field).map((v) => (
                          <option key={v}>{v}</option>
                        ))}
                      </select>
                    </label>
                  ),
              )}
              <label>
                Max {currency}
                <input
                  type="number"
                  min="0"
                  value={budget}
                  onChange={(e) => setBudget(e.target.value)}
                />
              </label>
            </div>
          )}
          {offers.length > 0 ? (
            <div className="shop-offers">
              {offers.map((p) => (
                <OfferCard key={p.id} offer={p} compare={compare} busy={busy} />
              ))}
            </div>
          ) : (
            <p>
              No matches with these details. Try a broader search or adjust your
              filters.
            </p>
          )}
        </section>
      ) : (
        !embedded && (
          <section>
            <div className="shop-section-head">
              <p className="eyebrow">WearBrief editorial</p>
              <h2>
                Start with an <i>inspiration.</i>
              </h2>
            </div>
            <div className="shop-inspirations">
              {editorialStories.map((s) => (
                <Link
                  href={"/discover?q=" + encodeURIComponent(s.pieces[0])}
                  key={s.name}
                  onClick={() => {
                    setQuery(s.pieces[0]);
                    setMode("text");
                    window.scrollTo({ top: 0, behavior: "smooth" });
                  }}
                >
                  <Image
                    src={"/editorial/" + s.image + ".webp"}
                    alt={s.alt}
                    width={400}
                    height={490}
                  />
                  <span>{s.season}</span>
                  <h3>{s.name}</h3>
                </Link>
              ))}
            </div>
          </section>
        )
      )}
    </div>
  );
}
