"use client";
import { useEffect, useRef, useState } from "react";
import { useWorkspaceRouter } from "./WorkspaceTransition";
import {
  fashionCategories,
  radarCountries,
  tiktokCountries,
  type RadarDashboard,
  type RadarPage,
  type RadarPlatform,
  type RadarReference,
} from "@/lib/brands/radar";
import { AdRadarCard, type CardActions } from "./AdRadarCard";
import Link from "./WorkspaceNavLink";
import { saveWorkspace, workspaceHref } from "@/lib/brands/merchant-journey";
import css from "./AdRadar.module.css";

type Props = {
  workspaceId: string;
  campaign?: { id: string; name: string };
  canEdit?: boolean;
  complimentary?: boolean;
  view: "ads" | "saved" | "competitors";
  adId?: string;
  platform?: RadarPlatform;
  initialQuery?: string;
  initialCountry?: string;
};
type Research = {
  mode: string;
  platform?: RadarPlatform;
  query?: string;
  category?: string;
  country?: string;
  media?: string;
  status?: string;
  id?: string;
  proof?: string;
  watchId?: string;
  start?: string;
  end?: string;
  language?: string;
  previous?: string;
};
const empty: RadarDashboard = {
  live: false,
  tiktok: false,
  ai: false,
  refs: [],
  watches: [],
  snapshots: [],
  history: [],
  nextBefore: null,
};
const endpoint = (w: string) =>
  "/api/brands/radar?workspace=" + encodeURIComponent(w);
async function json<T>(response: Response): Promise<T> {
  const body = await response.json();
  if (!response.ok)
    throw new Error(body.error || "The workspace request failed.");
  return body as T;
}
async function post<T>(w: string, body: Record<string, unknown>) {
  const request = { ...body };
  let storageKey = "";
  if (request.key) {
    const bytes = new TextEncoder().encode(
      JSON.stringify({ ...request, key: undefined, workspace: w }),
    );
    const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
    storageKey =
      "wearit-radar-pending-" +
      Array.from(digest, (b) => b.toString(16).padStart(2, "0")).join("");
    try {
      const previous = sessionStorage.getItem(storageKey);
      if (previous) request.key = previous;
      else sessionStorage.setItem(storageKey, String(request.key));
    } catch {
      /* The current click still carries its unique request key. */
    }
  }
  const response = await fetch(endpoint(w), {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(request),
  });
  if (
    storageKey &&
    (response.ok || [400, 401, 402, 403, 422, 429].includes(response.status))
  ) {
    try {
      sessionStorage.removeItem(storageKey);
    } catch {
      /* Storage is optional. */
    }
  }
  return json<T>(response);
}
function dashboardUrl(
  { workspaceId, view, adId, platform }: Props,
  before?: string,
) {
  const params = new URLSearchParams({
    workspace: workspaceId,
    view,
    platform: platform || "meta",
  });
  if (adId) params.set("ad", adId);
  if (before) params.set("before", before);
  return "/api/brands/radar?" + params;
}
function WorkspaceRadar(props: Props) {
  const { workspaceId, view, adId } = props;
  const researchCost = props.complimentary ? "Complimentary" : "1 credit";
  const router = useWorkspaceRouter();
  const [data, setData] = useState(empty),
    [loading, setLoading] = useState(!!workspaceId);
  const [busy, setBusy] = useState(false),
    lock = useRef(false);
  const [preparingReference, setPreparingReference] = useState("");
  const [error, setError] = useState(""),
    [notice, setNotice] = useState("");
  const [source, setSource] = useState<RadarPlatform>("meta"),
    [mode, setMode] = useState("search");
  const [page, setPage] = useState<RadarPage | null>(null),
    [search, setSearch] = useState<Research | null>(null);
  const [board, setBoard] = useState(""),
    [compare, setCompare] = useState<string[]>([]);
  const currentUrl = dashboardUrl(props);
  useEffect(() => {
    if (!workspaceId) return;
    const controller = new AbortController();
    fetch(currentUrl, { signal: controller.signal, cache: "no-store" })
      .then(json<RadarDashboard>)
      .then(setData)
      .catch((e) => {
        if (!controller.signal.aborted) setError(e.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [currentUrl, workspaceId]);
  async function run(fn: () => Promise<void>) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await fn();
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "The request could not be completed.",
      );
    } finally {
      lock.current = false;
      setBusy(false);
      setPreparingReference("");
    }
  }
  const reload = async () =>
    setData(
      await json<RadarDashboard>(
        await fetch(currentUrl, { cache: "no-store" }),
      ),
    );
  function update(ref: RadarReference) {
    const replace = (rows: RadarReference[]) =>
      rows.map((r) => (r.id === ref.id ? ref : r));
    setData((d) => ({
      ...d,
      refs: replace(d.refs).filter((r) => view !== "saved" || r.saved),
    }));
    setPage((p) => p && { ...p, refs: replace(p.refs) });
  }
  async function discover(input: Research, append = false) {
    const result = await post<RadarPage>(workspaceId, {
      action: "research",
      input,
      key: crypto.randomUUID(),
    });
    setPage((p) =>
      append && p
        ? {
            ...result,
            refs: [
              ...new Map(
                [...p.refs, ...result.refs].map((r) => [r.id, r]),
              ).values(),
            ],
          }
        : result,
    );
    setSearch(input);
    setNotice(
      result.cached
        ? "Showing a cached observation."
        : "Library observation saved.",
    );
    return result;
  }
  const actions: CardActions = {
    save: (r, saved, collection, notes) =>
      void run(async () => {
        update(
          await post<RadarReference>(workspaceId, {
            action: "save",
            id: r.id,
            saved,
            collection,
            notes,
          }),
        );
        setNotice(
          saved ? "Reference saved." : "Reference removed from saved research.",
        );
      }),
    analyze: (r, kind) =>
      void run(async () => {
        update(
          await post<RadarReference>(workspaceId, {
            action: "analyze",
            id: r.id,
            mode: kind,
            key: crypto.randomUUID(),
          }),
        );
        setNotice(
          kind === "worksheet"
            ? "Research worksheet ready."
            : "AI interpretation saved.",
        );
      }),
    campaign: (r) =>
      void run(async () => {
        const navigate = router.afterSave();
        if (!r.saved) {
          setPreparingReference(r.id);
          update(
            await post<RadarReference>(workspaceId, {
              action: "save",
              id: r.id,
              saved: true,
            }),
          );
        }
        if (props.campaign) {
          await saveWorkspace({ action: "attachResearch", workspace: workspaceId, campaign: props.campaign.id, reference: r.id });
          navigate(workspaceHref("campaigns", workspaceId, { campaign: props.campaign.id }));
          return;
        }
        navigate(
          "/brands/campaigns?" +
            new URLSearchParams({ workspace: workspaceId, reference: r.id }),
        );
      }),
    refresh: (r) =>
      void run(async () => {
        await discover({
          mode: "detail",
          platform: r.ad.platform,
          id: r.ad.id,
        });
        await reload();
      }),
  };
  const cards = view === "saved" || adId ? data.refs : page?.refs || [];
  const selected = cards.filter((r) => compare.includes(r.id));
  const savedBoards = Array.from(new Set(data.refs.map((r) => r.collection)))
    .filter(Boolean)
    .sort();
  const isLookup = view === "competitors" || mode === "advertisers";
  const lookupLabel =
    view === "competitors"
      ? "Find an advertiser to watch"
      : "Search advertiser pages";
  if (!workspaceId)
    return (
      <section className={css.radar}>
        <p>
          Sign in and choose a brand workspace to keep ad research, collections
          and competitor snapshots together.
        </p>
      </section>
    );
  return (
    <section className={css.radar} aria-label="AdRadar research">
      <header>
        {props.campaign && <Link href={workspaceHref("campaigns", workspaceId, { campaign: props.campaign.id })}>
          Back to {props.campaign.name}
        </Link>}
        <p className={css.overline}>AdRadar</p>
        <h2>
          {adId
            ? "Advertisement research"
            : view === "saved"
              ? "Research boards"
              : view === "competitors"
                ? "Competitor watchlist"
                : "Fashion ad library"}
        </h2>
        <p>
          {adId
            ? "Source metadata, observations and creative directions for your own product."
            : view === "saved"
              ? "Group references by campaign and compare their creative strategies."
              : view === "competitors"
                ? "Choose a specific advertiser page and track the ads returned at each refresh."
                : "Explore public advertising by product, fashion category or advertiser."}
        </p>
      </header>
      {loading && <p role="status">Loading workspace research…</p>}
      {!loading && !data.live && !error && view !== "saved" && (
        <p className={css.info}>
          Live ad research is awaiting provider and budget configuration. Saved
          observations are available below.
        </p>
      )}
      {error && (
        <p className={css.error} role="alert">
          {error}
        </p>
      )}
      {notice && (
        <p className={css.info} role="status">
          {notice}
        </p>
      )}
      {view !== "saved" && !adId && (
        <form
          className={css.search}
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget),
              v = (k: string) => String(f.get(k) || "").trim();
            const input: Research = isLookup
              ? { mode: "advertisers", query: v("query") }
              : {
                  mode: "search",
                  platform: source,
                  query: v("query"),
                  category: v("category") || undefined,
                  country: v("country"),
                  status: v("status") || "ALL",
                  media: v("media") || "ALL",
                  start: v("start") || undefined,
                  end: v("end") || undefined,
                  language: v("language")?.toUpperCase() || undefined,
                };
            void run(async () => {
              await discover(input);
            });
          }}
        >
          {view === "ads" && (
            <div className={css.row}>
              <label>
                Search by
                <select
                  value={mode}
                  onChange={(e) => {
                    setMode(e.target.value);
                    setPage(null);
                  }}
                >
                  <option value="search">Keyword or category</option>
                  <option value="advertisers">Meta advertiser page</option>
                </select>
              </label>
              {!isLookup && (
                <label>
                  Ad library
                  <select
                    value={source}
                    onChange={(e) => {
                      setSource(e.target.value as RadarPlatform);
                      setPage(null);
                    }}
                  >
                    <option value="meta">Meta</option>
                    {data.tiktok && <option value="tiktok">TikTok</option>}
                  </select>
                </label>
              )}
            </div>
          )}
          <div className={css.row}>
            <label>
              {isLookup ? lookupLabel : "Keyword or product"}
              <input
                name="query"
                maxLength={120}
                defaultValue={(props.initialQuery || "").slice(0, 120)}
                required={isLookup}
                placeholder={
                  isLookup ? "Advertiser name" : "e.g. linen trousers"
                }
              />
            </label>
            {!isLookup && (
              <>
                <label>
                  Fashion category
                  <select name="category">
                    <option value="">Any category</option>
                    {fashionCategories.map((c) => (
                      <option key={c}>{c}</option>
                    ))}
                  </select>
                </label>
                <label>
                  Delivery country
                  <select name="country" key={source}
                    defaultValue={source === "tiktok" && !tiktokCountries.includes(props.initialCountry || "")
                      ? "ALL" : props.initialCountry || "ALL"}>
                    {Object.entries(radarCountries)
                      .filter(
                        ([k]) =>
                          source === "meta" || tiktokCountries.includes(k),
                      )
                      .map(([k, v]) => (
                        <option key={k} value={k}>
                          {v}
                        </option>
                      ))}
                  </select>
                </label>
              </>
            )}
          </div>
          {!isLookup && (
            <details className={css.disclosure}>
              <summary>More filters</summary>
              <div className={css.row}>
                <label>
                  Status
                  <select name="status">
                    <option value="ALL">Any status</option>
                    <option value="ACTIVE">Active</option>
                    <option value="INACTIVE">Inactive</option>
                  </select>
                </label>
                <label>
                  Creative type
                  <select name="media">
                    <option value="ALL">Any type</option>
                    <option value="IMAGE">Image</option>
                    <option value="VIDEO">Video</option>
                  </select>
                </label>
                <label>
                  {source === "meta" ? "From start date" : "Last shown from"}
                  <input name="start" type="date" />
                </label>
                <label>
                  {source === "meta" ? "Through date" : "Last shown through"}
                  <input name="end" type="date" />
                </label>
                {source === "meta" && (
                  <label>
                    Language code
                    <input
                      name="language"
                      placeholder="e.g. EN"
                      pattern="[A-Za-z]{2}"
                      maxLength={2}
                    />
                  </label>
                )}
              </div>
            </details>
          )}
          <button className={css.primary} disabled={!data.live || busy}>
            {busy
              ? "Working…"
              : isLookup
                ? `Find pages · ${researchCost}`
                : `Search ads · ${researchCost}`}
          </button>
        </form>
      )}
      {!!page?.companies.length && (
        <div className={css.grid}>
          {page.companies.map((company) => (
            <article className={css.card} key={company.id}>
              <p className={css.overline}>Meta advertiser page</p>
              <h3>{company.name}</h3>
              <p>
                {company.category} · Page {company.id}
              </p>
              <a
                href={"https://www.facebook.com/" + company.id}
                rel="noreferrer"
                target="_blank"
              >
                Check advertiser page ↗
              </a>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const f = new FormData(e.currentTarget);
                  const country = String(f.get("country"));
                  void run(async () => {
                    if (view === "competitors") {
                      await post(workspaceId, {
                        action: "watch",
                        id: company.id,
                        proof: page.hit,
                        country,
                        category: f.get("category"),
                        website: f.get("website"),
                      });
                      await reload();
                      setNotice(company.name + " added to watchlist.");
                    } else
                      await discover({
                        mode: "advertiserAds",
                        id: company.id,
                        proof: page.hit,
                        country,
                      });
                  });
                }}
              >
                <label>
                  Country
                  <select name="country">
                    {Object.entries(radarCountries).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                </label>
                {view === "competitors" && (
                  <>
                    <label>
                      Fashion category
                      <select name="category">
                        {fashionCategories.map((c) => (
                          <option key={c}>{c}</option>
                        ))}
                      </select>
                    </label>
                    <label>
                      Website (optional)
                      <input name="website" type="url" placeholder="https://" />
                    </label>
                  </>
                )}
                <button disabled={busy}>
                  {view === "competitors"
                    ? "Watch this page"
                    : `Search this advertiser · ${researchCost}`}
                </button>
              </form>
            </article>
          ))}
        </div>
      )}
      {view === "competitors" && (
        <div className={css.grid}>
          {data.watches.map((w) => {
            const snapshots = data.snapshots.filter(
              (s) => s.competitor_id === w.id,
            );
            return (
              <article key={w.id} className={css.card}>
                <p className={css.overline}>
                  {w.platform} · {w.country} · {w.category}
                </p>
                <h3>{w.name}</h3>
                <p>
                  Page {w.advertiser_id}
                  {w.website && (
                    <>
                      {" "}
                      ·{" "}
                      <a href={w.website} rel="noreferrer" target="_blank">
                        Website ↗
                      </a>
                    </>
                  )}
                </p>
                <div className={css.tools}>
                  <button
                    className={css.primary}
                    disabled={busy || !data.live}
                    onClick={() =>
                      void run(async () => {
                        const result = await post<RadarPage>(workspaceId, {
                          action: "research",
                          input: { mode: "refresh", watchId: w.id },
                          key: crypto.randomUUID(),
                        });
                        await reload();
                        setNotice(
                          result.cached
                            ? "Showing the latest 15-minute snapshot."
                            : "Snapshot recorded.",
                        );
                      })
                    }
                  >
                    Refresh snapshot · {researchCost}
                  </button>
                  <button
                    disabled={busy}
                    onClick={() => {
                      if (
                        window.confirm(
                          "Remove this competitor and its snapshot history?",
                        )
                      )
                        void run(async () => {
                          await post(workspaceId, {
                            action: "unwatch",
                            id: w.id,
                          });
                          await reload();
                        });
                    }}
                  >
                    Remove
                  </button>
                </div>
                {snapshots.length === 0 && (
                  <p>
                    No observations yet. Refresh to capture the first page of
                    active ads.
                  </p>
                )}
                {snapshots.length > 0 && (
                  <p>
                    Last observed{" "}
                    {new Date(snapshots[0].retrieved_at).toLocaleString()}. Each
                    snapshot covers one page of active ads.
                  </p>
                )}
                {snapshots.map((s) => (
                  <details key={s.id} className={css.disclosure}>
                    <summary>
                      {new Date(s.retrieved_at).toLocaleString()} ·{" "}
                      {s.ads.length} observed
                    </summary>
                    <p>
                      {s.baseline
                        ? "First observation. This is the baseline for future comparisons."
                        : s.new_ids.length +
                          " newly discovered · " +
                          s.returning_ids.length +
                          " previously observed"}
                    </p>
                    <p>
                      Formats observed ·{" "}
                      {Object.entries(
                        s.ads.reduce<Record<string, number>>((acc, a) => {
                          const k = a.format || "Unavailable";
                          acc[k] = (acc[k] || 0) + 1;
                          return acc;
                        }, {}),
                      )
                        .map(([k, v]) => k + " (" + v + ")")
                        .join(", ") || "None"}
                    </p>
                    <p>
                      {s.baseline
                        ? "Offer language observed"
                        : "New offer language"}{" "}
                      ·{" "}
                      {(s.baseline ? s.offers : s.new_offers).join(", ") ||
                        "None detected"}
                    </p>
                    <ul>
                      {s.ads.map((a) => (
                        <li key={a.id}>
                          <a
                            href={
                              "/brands/intelligence/ads?" +
                              new URLSearchParams({
                                workspace: workspaceId,
                                ad: a.id,
                                platform: a.platform,
                              })
                            }
                          >
                            {a.format || "Ad"} · {a.id}
                          </a>
                        </li>
                      ))}
                    </ul>
                  </details>
                ))}
              </article>
            );
          })}
        </div>
      )}
      {view === "saved" && savedBoards.length > 0 && (
        <label className={css.board}>
          Research board
          <select value={board} onChange={(e) => setBoard(e.target.value)}>
            <option value="">All saved references</option>
            {savedBoards.map((b) => (
              <option key={b}>{b}</option>
            ))}
          </select>
        </label>
      )}
      {selected.length === 2 && (
        <section className={css.card}>
          <h3>Compare creative strategies</h3>
          <div className={css.compare}>
            {selected.map((r) => (
              <div key={r.id}>
                <strong>{r.ad.advertiser || r.ad.id}</strong>
                <p>Format · {r.ad.format || "Unavailable"}</p>
                <p>CTA · {r.ad.cta || "Unavailable"}</p>
                <p>Offer language · {r.ad.offer || "Unavailable"}</p>
                <p>Research notes · {r.notes || "None saved"}</p>
              </div>
            ))}
          </div>
        </section>
      )}
      <div className={css.grid}>
        {cards
          .filter((r) => !board || r.collection === board)
          .map((r) => (
            <AdRadarCard
              campaignId={props.campaign?.id}
              canEdit={props.canEdit !== false}
              researchCost={researchCost}
              key={r.id}
              refData={r}
              workspaceId={workspaceId}
              busy={busy}
              preparingCampaign={preparingReference === r.id}
              ai={data.ai}
              live={data.live}
              detail={!!adId}
              actions={actions}
              compare={compare.includes(r.id)}
              onCompare={
                view === "saved"
                  ? () =>
                      setCompare((prev) =>
                        prev.includes(r.id)
                          ? prev.filter((id) => id !== r.id)
                          : [...prev.slice(-1), r.id],
                      )
                  : undefined
              }
            />
          ))}
      </div>
      {adId && data.history.length > 0 && (
        <details className={css.disclosure}>
          <summary>Observation history ({data.history.length})</summary>
          <ul>
            {data.history.map((o, i) => (
              <li key={i}>
                {new Date(o.retrieved_at).toLocaleString()} ·{" "}
                {o.format || "Format unavailable"} ·{" "}
                {o.active === null
                  ? "Status unavailable"
                  : o.active
                    ? "Active"
                    : "Inactive"}
              </li>
            ))}
          </ul>
        </details>
      )}
      {page?.next && search && !adId && (
        <button
          disabled={busy || !data.live}
          onClick={() =>
            void run(async () => {
              await discover({ ...search, previous: page.next! }, true);
            })
          }
        >
          Load next page · {researchCost}
        </button>
      )}
      {view === "saved" && data.nextBefore && (
        <button
          disabled={busy}
          onClick={() =>
            void run(async () => {
              const next = await json<RadarDashboard>(
                await fetch(dashboardUrl(props, data.nextBefore!), {
                  cache: "no-store",
                }),
              );
              setData((d) => ({
                ...d,
                refs: [...d.refs, ...next.refs],
                nextBefore: next.nextBefore,
              }));
            })
          }
        >
          Show more saved references
        </button>
      )}
      {!loading &&
        !error &&
        cards.length === 0 &&
        !page?.companies.length &&
        (view === "saved" || adId || page) && (
          <p>
            {adId
              ? "This ad has no observations in this workspace."
              : view === "saved"
                ? "Your board is empty. Save a reference from the fashion ad library to start a collection."
                : "The library returned no matching results."}
          </p>
        )}
    </section>
  );
}
export default function AdRadar(props: Props) {
  return (
    <WorkspaceRadar
      key={[
        props.workspaceId,
        props.view,
        props.adId,
        props.platform,
        props.initialQuery,
        props.initialCountry,
      ].join("/")}
      {...props}
    />
  );
}
