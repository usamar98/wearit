"use client";

import Link from "next/link";
import { ArrowUpRight, Search } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { publicMarket, publicMarkets, type PublicMarket } from "@/lib/brands/public-radar";
import type { PublicAdCreative, PublicAdSearchResult } from "@/lib/brands/public-ad-types";
import { PublicAdPreview } from "./PublicAdPreview";
import css from "./PublicRadar.module.css";

type Intent = { query: string; country: PublicMarket };
type SearchState =
  | { status: "idle" }
  | { status: "loading"; intent: Intent }
  | { status: "error"; intent: Intent; message: string }
  | { status: "ready"; intent: Intent; result: PublicAdSearchResult };

type Props = {
  initialQuery?: string;
  initialMarket?: PublicMarket;
  initialResult?: PublicAdSearchResult;
  featured?: PublicAdCreative[];
  inline?: boolean;
};

function AdCard({ ad }: { ad: PublicAdCreative }) {
  return (
    <li className={css.adCard}>
      {ad.media && <div className={css.mediaFrame}><PublicAdPreview ad={ad} /></div>}
      <div className={css.adDetails}>
        <div className={css.adMeta}>
          <span>{ad.platform}</span>
          <span>{ad.provenance === "live" ? "Live search" : "Campaign archive"}</span>
        </div>
        <h4>{ad.advertiser || "Advertiser unavailable"}</h4>
        {ad.copy && <p className={css.adCopy}>{ad.copy}</p>}
        {!ad.media && <p className={css.textOnly}>The source supplied text only.</p>}
        <a className={css.credit} href={ad.source} target="_blank" rel="noreferrer"
          aria-label={`Original source for ${ad.advertiser || "this advertisement"} (opens in a new tab)`}>
          Original source <ArrowUpRight size={13} aria-hidden="true" />
        </a>
      </div>
    </li>
  );
}

function summary(state: SearchState) {
  if (state.status === "idle") return "";
  const market = state.intent.country === "ALL" ? "all markets" : publicMarkets[state.intent.country];
  if (state.status === "loading") return `Searching for “${state.intent.query}” in ${market}…`;
  if (state.status === "error") return state.message;
  const n = state.result.ads.length;
  return n ? `${n} ${n === 1 ? "ad" : "ads"} for “${state.intent.query}” in ${market}`
    : `No matching ads for “${state.intent.query}” in ${market}.`;
}

export function PublicRadarSearch({ initialQuery = "", initialMarket = "ALL", initialResult, featured = [], inline = false }: Props) {
  const [state, setState] = useState<SearchState>(() => initialResult
    ? { status: "ready", intent: { query: initialQuery, country: initialMarket }, result: initialResult }
    : { status: "idle" });
  const active = useRef<{ key: string; controller: AbortController } | null>(null);
  const form = useRef<HTMLFormElement>(null);
  const examples = [...new Set(featured.flatMap(ad => ad.advertiser ? [ad.advertiser] : []))].slice(0, 3);
  useEffect(() => () => active.current?.controller.abort(), []);

  async function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const intent = { query: String(data.get("q") || "").trim(), country: publicMarket(data.get("country")) };
    if (!intent.query) return;
    const params = new URLSearchParams({ q: intent.query, country: intent.country });
    if (active.current?.key === params.toString()) return;
    active.current?.controller.abort();
    const controller = new AbortController();
    active.current = { key: params.toString(), controller };
    setState({ status: "loading", intent });
    if (!inline) window.history.replaceState(window.history.state, "", "/adradar?" + params);
    try {
      const response = await fetch("/api/adradar/search", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(intent), signal: controller.signal,
      });
      const result = await response.json();
      if (!response.ok || !Array.isArray(result.ads)) {
        throw new Error(typeof result.error === "string" ? result.error : "AdRadar could not retrieve these ads. Try again.");
      }
      if (!controller.signal.aborted) setState({ status: "ready", intent, result });
    } catch (error) {
      if (!controller.signal.aborted) setState({
        status: "error", intent,
        message: error instanceof TypeError || !(error instanceof Error) || error instanceof SyntaxError
          ? "AdRadar could not retrieve these ads. Check your connection and try again." : error.message,
      });
    } finally {
      if (active.current?.controller === controller) active.current = null;
    }
  }

  return (
    <>
      <div className={css.panel}>
        <form ref={form} aria-label="Public ad search" action="/adradar" method="get" onSubmit={search}>
          <div className={css.fields}>
            <label>
              Brand or product keyword
              <input name="q" type="text" defaultValue={initialQuery} required maxLength={100}
                pattern={".*\\S.*"} placeholder="e.g. running shoes" />
            </label>
            <label>
              Market
              <select name="country" defaultValue={initialMarket}>
                {Object.entries(publicMarkets).map(([value, label]) => (
                  <option key={value} value={value}>{value === "ALL" ? "All markets" : label}</option>
                ))}
              </select>
            </label>
          </div>
          <button className={css.primary} type="submit"><Search size={16} aria-hidden="true" /> Search ads</button>
        </form>
        {examples.length > 0 && <div className={css.examples}>
          <span>Try</span>
          {examples.map(brand => <a key={brand} href={"/adradar?" + new URLSearchParams({ q: brand, country: "ALL" })}
            onClick={(event) => {
              const field = form.current?.elements.namedItem("q");
              if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || !(field instanceof HTMLInputElement)) return;
              event.preventDefault();
              field.value = brand;
              form.current?.requestSubmit();
            }}>{brand}</a>)}
        </div>}
      </div>
      {state.status === "idle" && featured.length > 0 ? (
        <div className={css.results}>
          <h3>Featured campaigns</h3>
          <ul className={css.adGrid} aria-label="Featured advertisements">
            {featured.map(ad => <AdCard key={ad.source} ad={ad} />)}
          </ul>
        </div>
      ) : state.status !== "idle" && (
        <div className={css.results}>
          <div role="status"><h3>{summary(state)}</h3></div>
          {state.status === "ready" && <>
            {state.result.coverage === "archive" && <p className={css.coverage}>Results from the campaign archive.</p>}
            {state.result.unavailableSources.length > 0 &&
              <p className={css.coverage}>Live coverage is unavailable for {state.result.unavailableSources.join(" and ")}.</p>}
            {state.result.ads.length ? (
              <ul className={css.adGrid} aria-label="Matching advertisements">
                {state.result.ads.map((ad) => <AdCard key={ad.source} ad={ad} />)}
              </ul>
            ) : <p className={css.coverage}>Try a different brand, garment or market.</p>}
            {inline && state.result.coverage === "archive" && state.result.ads.length > 0 && <Link className={css.resultLink} href={"/adradar?" + new URLSearchParams({ q: state.intent.query, country: state.intent.country })} prefetch={false}>
              Open this search in AdRadar <ArrowUpRight size={14} aria-hidden="true" />
            </Link>}
          </>}
        </div>
      )}
    </>
  );
}
