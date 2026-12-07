"use client";

import Link from "next/link";
import { ArrowUpRight, Search } from "lucide-react";
import { useState, type FormEvent } from "react";
import { librarySearch, publicMarket, publicMarkets, type PublicMarket } from "@/lib/brands/public-radar";
import css from "./PublicRadar.module.css";

type Props = { initialQuery?: string; initialMarket?: PublicMarket; inline?: boolean };

export function PublicRadarSearch({ initialQuery = "", initialMarket = "ALL", inline = false }: Props) {
  const [intent, setIntent] = useState({ query: initialQuery, market: initialMarket });
  const links = intent.query ? librarySearch(intent.query, intent.market) : null;
  function search(event: FormEvent<HTMLFormElement>) {
    if (!inline) return;
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setIntent({
      query: String(data.get("q") ?? "").trim().slice(0, 100),
      market: publicMarket(data.get("country")),
    });
  }
  return (
    <div className={css.panel}>
      <form aria-label="Public ad search" action="/adradar" method="get" onSubmit={search}>
        <div className={css.fields}>
          <label>
            Brand or product keyword
            <input name="q" type="text" defaultValue={initialQuery} required maxLength={100}
              pattern={".*\\S.*"} placeholder="e.g. linen trousers" />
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
        <button className={css.primary} type="submit"><Search size={16} aria-hidden="true" /> Find ad libraries</button>
      </form>
      <div aria-live="polite" aria-atomic="true">
        {links && (
          <div className={css.results}>
            <h3>Libraries for “{intent.query}”</h3>
            <p>{intent.market === "ALL" ? "All supported markets" : publicMarkets[intent.market]} · Source results open in a new tab.</p>
            <a className={css.source} href={links.meta} target="_blank" rel="noreferrer">
              <span>Meta Ad Library<small>Active Facebook and Instagram ads</small></span>
              <ArrowUpRight size={18} aria-hidden="true" />
            </a>
            {links.tiktok ? (
              <a className={css.source} href={links.tiktok} target="_blank" rel="noreferrer">
                <span>TikTok Ad Library<small>Commercial videos shown in Europe</small></span>
                <ArrowUpRight size={18} aria-hidden="true" />
              </a>
            ) : (
              <p className={css.coverage}>Choose a European market or All markets to include TikTok’s ad library.</p>
            )}
            <Link className={css.textLink} href={links.workspace} prefetch={false}>
              Research this keyword in my workspace <ArrowUpRight size={14} aria-hidden="true" />
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}
