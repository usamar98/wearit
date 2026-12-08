"use client";
import { useEffect, useRef, useState } from "react";
import Link from "./WorkspaceNavLink";
import SeasonalCalendar from "./SeasonalCalendar";
import {
  compareDemandMarkets,
  demandLanguages,
  demandMarkets,
  demandQuerySchema,
  scoreDemandOpportunity,
  type DemandKeyword,
  type DemandQuery,
  type DemandReport,
} from "@/lib/brands/demand";
import { workspaceHref } from "@/lib/brands/merchant-journey";
import {
  defaultRankingWeights,
  type PlannerProduct,
} from "@/lib/brands/campaign-planner";
import css from "./Planner.module.css";

type Status = {
  enabled: boolean;
  reason: string | null;
  credits: number;
  estimatedUsd: number;
  reports: DemandReport[];
};
type Quote = Omit<Status, "reports"> & { cached: DemandReport | null };
const stamp = (date: string) =>
  new Date(date).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
const volume = (n: number | null) =>
  n == null ? "Unavailable" : n.toLocaleString();
const defaultWeights = defaultRankingWeights;
function SeasonHistory({ row, asOf }: { row: DemandKeyword; asOf: string }) {
  const months = row.months
    .filter((m) => m.month < asOf.slice(0, 7))
    .sort((a, b) => b.month.localeCompare(a.month))
    .slice(0, 12);
  if (!months.length) return <p>Monthly search history is unavailable.</p>;
  const max = Math.max(...months.map((m) => m.volume));
  const peak = months
    .filter((m) => m.volume === max)
    .map((m) => m.month)
    .join(", ");
  return (
    <>
      <p>
        {max > 0
          ? `Highest observed volume in this window · ${peak} (${volume(max)} searches).`
          : "All reported months have zero estimated searches."}
      </p>
      <div className={css.tableWrap}>
        <table>
          <caption>Available completed months</caption>
          <thead>
            <tr>
              <th>Month</th>
              <th>Estimated searches</th>
            </tr>
          </thead>
          <tbody>
            {months.map((m) => (
              <tr key={m.month}>
                <th scope="row">{m.month}</th>
                <td>{volume(m.volume)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
export default function DemandRadar({
  workspace,
  products,
  canEdit,
  complimentary,
}: {
  workspace: string;
  products: PlannerProduct[];
  canEdit: boolean;
  complimentary: boolean;
}) {
  const [status, setStatus] = useState<Status | null>(null),
    [notice, setNotice] = useState(""),
    [busy, setBusy] = useState(false),
    [reload, setReload] = useState(0);
  const [query, setQuery] = useState<DemandQuery>({
      keyword: "",
      country: "US",
      language: "en",
    }),
    [product, setProduct] = useState(""),
    [category, setCategory] = useState("");
  const [related, setRelated] = useState(""),
    [season, setSeason] = useState(""),
    [quote, setQuote] = useState<Quote | null>(null),
    [chosen, setChosen] = useState<DemandReport | null>(null);
  const [compareId, setCompareId] = useState(""),
    [weights, setWeights] = useState(defaultWeights);
  const key = useRef("");
  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/brands/demand?" + new URLSearchParams({ workspace }), {
      cache: "no-store",
      signal: controller.signal,
    })
      .then(async (r) => {
        const v = await r.json();
        if (!r.ok)
          throw new Error(v.error || "Research history could not be loaded.");
        if (!controller.signal.aborted) {
          setStatus(v);
          setChosen((old) => old || v.reports[0] || null);
        }
      })
      .catch((error) => {
        if (!controller.signal.aborted) setNotice(error.message);
      });
    return () => controller.abort();
  }, [workspace, reload]);
  function changeQuery<K extends keyof DemandQuery>(
    field: K,
    value: DemandQuery[K],
  ) {
    setQuery((old) => ({ ...old, [field]: value }));
    setQuote(null);
    key.current = "";
    setNotice("");
  }
  async function request(action: "quote" | "research") {
    if (busy) return;
    const parsed = demandQuerySchema.safeParse(query);
    if (!parsed.success) {
      setNotice(
        "Enter a product keyword of 2–80 characters and choose a supported market and language.",
      );
      return;
    }
    setBusy(true);
    setNotice("");
    try {
      if (action === "research") key.current ||= crypto.randomUUID();
      const response = await fetch("/api/brands/demand", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          workspace,
          action,
          ...parsed.data,
          ...(action === "research"
            ? { confirmCredits: 1, requestKey: key.current }
            : {}),
        }),
      });
      const body = await response.json();
      if (!response.ok)
        throw new Error(body.error || "Research could not be completed.");
      if (action === "quote" && !body.cached) {
        setQuote(body);
        return;
      }
      const report: DemandReport =
        action === "quote" ? body.cached : body.report;
      setChosen(report);
      setStatus(
        (old) =>
          old && {
            ...old,
            reports: [report, ...old.reports.filter((r) => r.id !== report.id)],
          },
      );
      setCompareId("");
      setQuote(null);
      key.current = "";
      setNotice(
        action === "quote" || body.cached
          ? "Opened the cached report."
          : "Research report saved.",
      );
    } catch (error) {
      setNotice(
        error instanceof Error
          ? error.message
          : "Research is temporarily unavailable.",
      );
    } finally {
      setBusy(false);
    }
  }
  const context = {
    keyword: chosen?.keyword || query.keyword,
    country: chosen?.country || query.country,
    category,
    relatedCategories: related
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean),
    season,
  };
  const ranked = chosen
    ? [chosen.seed, ...chosen.related]
        .filter((r) => !!r)
        .map((row) => ({
          row,
          ...scoreDemandOpportunity(
            row,
            context,
            new Date(chosen.observedAt),
            weights,
          ),
        }))
        .sort(
          (a, b) =>
            (b.score ?? -1) - (a.score ?? -1) ||
            a.row.keyword.localeCompare(b.row.keyword),
        )
    : [];
  const candidates = chosen
    ? (status?.reports.filter(
        (r) =>
          r.id !== chosen.id &&
          r.country !== chosen.country &&
          r.keyword === chosen.keyword &&
          r.language === chosen.language,
      ) ?? [])
    : [];
  const comparison = candidates.find((r) => r.id === compareId);
  const common =
    chosen && comparison ? compareDemandMarkets(chosen, comparison) : null;
  return (
    <div className={css.panel}>
      <p>
        Explore what people search for, compare markets and carry a measured
        opportunity into a product campaign.
      </p>
      <section>
        <h2>Research a product</h2>
        <form
          className={css.panel}
          onSubmit={(e) => {
            e.preventDefault();
            void request("quote");
          }}
        >
          <fieldset disabled={busy} className={css.grid}>
            <label>
              Existing product
              <select
                value={product}
                onChange={(e) => {
                  setProduct(e.target.value);
                  const p = products.find((p) => p.id === e.target.value);
                  if (p) {
                    changeQuery("keyword", p.name);
                    setCategory(p.category || "");
                  }
                }}
              >
                <option value="">Research without a product</option>
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Product keyword
              <input
                value={query.keyword}
                required
                minLength={2}
                maxLength={80}
                placeholder="e.g. belted wool coat"
                onChange={(e) => changeQuery("keyword", e.target.value)}
              />
            </label>
            <label>
              Target country
              <select
                value={query.country}
                onChange={(e) =>
                  changeQuery(
                    "country",
                    e.target.value as DemandQuery["country"],
                  )
                }
              >
                {Object.entries(demandMarkets).map(([k, t]) => (
                  <option key={k} value={k}>
                    {t}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Search language
              <select
                value={query.language}
                onChange={(e) =>
                  changeQuery(
                    "language",
                    e.target.value as DemandQuery["language"],
                  )
                }
              >
                {Object.entries(demandLanguages).map(([k, t]) => (
                  <option key={k} value={k}>
                    {t}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Product category
              <input
                maxLength={120}
                value={category}
                onChange={(e) => setCategory(e.target.value)}
              />
            </label>
            <label>
              Preferred campaign season
              <select
                value={season}
                onChange={(e) => setSeason(e.target.value)}
              >
                <option value="">Any season</option>
                {["winter", "spring", "summer", "autumn"].map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Related categories
              <input
                value={related}
                maxLength={200}
                placeholder="Outerwear, knitwear"
                onChange={(e) => setRelated(e.target.value)}
              />
            </label>
          </fieldset>
          {canEdit && (
            <div>
              <button className="brand-primary" disabled={busy || !status}>
                {busy ? "Checking…" : "Check availability and cost"}
              </button>
            </div>
          )}
          {quote && (
            <div className={css.notice}>
              <p>
                <strong>New DataForSEO report</strong> ·{" "}
                {complimentary
                  ? "complimentary workspace"
                  : quote.credits + " research credit"}
                {quote.estimatedUsd > 0 &&
                  " · provider estimate $" + quote.estimatedUsd.toFixed(4)}
              </p>
              {quote.enabled ? (
                <button
                  className="brand-plain"
                  disabled={busy}
                  type="button"
                  onClick={() => void request("research")}
                >
                  Confirm demand research
                </button>
              ) : (
                <p>{quote.reason || "Live research is unavailable."}</p>
              )}
            </div>
          )}
          {status && !status.enabled && (
            <p className={css.note}>
              {status.reason ||
                "Live research is currently unavailable. Saved reports are available below."}
            </p>
          )}
          {!canEdit && (
            <p className={css.note}>
              Workspace viewers can explore saved research.
            </p>
          )}
        </form>
      </section>
      {notice && (
        <p role="status" className={css.notice}>
          {notice}
        </p>
      )}
      <SeasonalCalendar workspace={workspace} country={query.country} language={query.language}
        product={product} report={chosen} canEdit={canEdit} />
      {!status && notice && (
        <button
          className="brand-plain"
          onClick={() => {
            setNotice("");
            setReload((n) => n + 1);
          }}
        >
          Retry research history
        </button>
      )}
      {status && (
        <section>
          <h2>Saved research</h2>
          {status.reports.length ? (
            <label>
              Open a report
              <select
                value={chosen?.id || ""}
                onChange={(e) => {
                  setChosen(
                    status.reports.find((r) => r.id === e.target.value) || null,
                  );
                  setCompareId("");
                }}
              >
                {status.reports.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.keyword} · {r.country} · {r.language} ·{" "}
                    {stamp(r.observedAt)}
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <p>
              No reports yet. Check a keyword above to see whether a cached
              report is available.
            </p>
          )}
        </section>
      )}
      {chosen && (
        <>
          <section>
            <h2>{chosen.keyword}</h2>
            <p>
              {demandMarkets[chosen.country]} ·{" "}
              {demandLanguages[chosen.language]} · {chosen.source} · retrieved{" "}
              {stamp(chosen.observedAt)}
            </p>
            <p className={css.note}>
              Search volume and intent come from the provider. The opportunity
              score ranks ideas using the available factors and your category
              and season.
            </p>
            <details>
              <summary>Opportunity score weights</summary>
              <div className={css.counts}>
                {(Object.keys(weights) as (keyof typeof weights)[]).map((k) => (
                  <label key={k}>
                    {k}
                    <input
                      type="number"
                      min={0}
                      max={100}
                      value={weights[k]}
                      onChange={(e) =>
                        setWeights((old) => ({
                          ...old,
                          [k]: Math.min(
                            100,
                            Math.max(0, Number(e.target.value)),
                          ),
                        }))
                      }
                    />
                  </label>
                ))}
              </div>
            </details>
            {ranked.length ? (
              <ul className={css.list}>
                {ranked.map(({ row, score, growth, factors }) => (
                  <li key={row.keyword}>
                    <strong>{row.keyword}</strong>
                    <p>
                      {volume(row.volume)} estimated monthly searches ·{" "}
                      {row.intent || "Intent unavailable"} · difficulty{" "}
                      {row.difficulty ?? "unavailable"}
                    </p>
                    <p>
                      Opportunity{" "}
                      {score === null ? "unavailable" : score + " / 100"}
                      {growth &&
                        ` · ${growth.percent}% change across consecutive three-month periods (${growth.from} to ${growth.through})`}
                    </p>
                    <details>
                      <summary>Factors and historical demand</summary>
                      <p>
                        {factors
                          .map((f) => `${f.key} ${f.value ?? "unavailable"}`)
                          .join(" · ")}
                      </p>
                      <p>
                        Provider update{" "}
                        {row.updatedAt ? stamp(row.updatedAt) : "unavailable"}
                      </p>
                      <SeasonHistory row={row} asOf={chosen.observedAt} />
                    </details>
                    {canEdit && (
                      <Link
                        href={workspaceHref("campaigns/planner", workspace, {
                          research: chosen.id,
                          keyword: row.keyword,
                          ...(product ? { product } : {}),
                          weights: [
                            weights.demand,
                            weights.growth,
                            weights.season,
                            weights.relevance,
                            weights.intent,
                          ].join(","),
                          ...(season ? { season } : {}),
                          ...(category ? { category } : {}),
                          ...(related ? { relatedCategories: related } : {}),
                        })}
                      >
                        Plan a campaign for {row.keyword}
                      </Link>
                    )}
                  </li>
                ))}
              </ul>
            ) : (
              <p>The provider returned no measured keywords for this query.</p>
            )}
          </section>
          <section>
            <h2>Country comparison</h2>
            <p>
              Compare the same term and language in the most recent completed
              month both reports cover.
            </p>
            {candidates.length ? (
              <label>
                Comparison market
                <select
                  value={compareId}
                  onChange={(e) => setCompareId(e.target.value)}
                >
                  <option value="">Choose a saved market</option>
                  {candidates.map((r) => (
                    <option key={r.id} value={r.id}>
                      {demandMarkets[r.country]} · {stamp(r.observedAt)}
                    </option>
                  ))}
                </select>
              </label>
            ) : (
              <p>
                Research “{chosen.keyword}” in another country using{" "}
                {demandLanguages[chosen.language]} to compare markets.
              </p>
            )}
            {comparison && (
              <p>
                {common
                  ? `${common.month} · ${demandMarkets[chosen.country]} ${volume(common.left)} · ${demandMarkets[comparison.country]} ${volume(common.right)} estimated searches.`
                  : "These reports have no comparable closed month."}
              </p>
            )}
          </section>
        </>
      )}
    </div>
  );
}
