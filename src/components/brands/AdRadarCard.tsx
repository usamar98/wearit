"use client";
import Link from "./WorkspaceNavLink";
import type { RadarReference } from "@/lib/brands/radar";
import css from "./AdRadar.module.css";

export type CardActions = {
  save: (
    ref: RadarReference,
    saved: boolean,
    collection?: string,
    notes?: string,
  ) => void;
  analyze: (ref: RadarReference, mode: "worksheet" | "ai") => void;
  campaign: (ref: RadarReference) => void;
  refresh: (ref: RadarReference) => void;
};
export const observedDate = (v: string | null) =>
  v
    ? new Date(v).toLocaleDateString(undefined, {
        year: "numeric",
        month: "short",
        day: "numeric",
        timeZone: "UTC",
      })
    : "Unavailable";
export function AdRadarCard({
  refData: r,
  workspaceId,
  campaignId,
  canEdit,
  researchCost,
  busy,
  preparingCampaign,
  ai,
  live,
  detail,
  actions,
  compare,
  onCompare,
}: {
  refData: RadarReference;
  workspaceId: string;
  campaignId?: string;
  canEdit: boolean;
  researchCost: string;
  busy: boolean;
  preparingCampaign: boolean;
  ai: boolean;
  live: boolean;
  detail: boolean;
  actions: CardActions;
  compare?: boolean;
  onCompare?: () => void;
}) {
  const a = r.ad;
  const sourceName =
    a.platform === "meta" ? "Meta Ad Library" : "TikTok Ads Library";
  const url =
    "/brands/intelligence/ads?" +
    new URLSearchParams({
      workspace: workspaceId,
      ...(campaignId ? { campaign: campaignId } : {}),
      platform: a.platform,
      ad: a.id,
    });
  return (
    <article className={css.card}>
      <div className={css.row}>
        <span className={css.overline}>{sourceName}</span>
        <span className={css.badge}>
          {a.active === null
            ? "Status unavailable"
            : a.active
              ? "Active"
              : "Inactive"}
        </span>
      </div>
      <h3 className={css.cardTitle}>
        {a.advertiser || "Advertiser unavailable"}
      </h3>
      <p className={css.excerpt}>
        {a.copy || "The library did not supply ad copy for this observation."}
      </p>
      <dl className={css.facts}>
        <dt>Format</dt>
        <dd>{a.format || "Unavailable"}</dd>
        <dt>{a.platform === "tiktok" ? "First shown" : "Start date"}</dt>
        <dd>{observedDate(a.start)}</dd>
        {detail && (
          <>
            <dt>
              {a.platform === "tiktok" ? "Last shown" : "Source end date"}
            </dt>
            <dd>{observedDate(a.end)}</dd>
            <dt>Advertiser ID</dt>
            <dd>{a.advertiserId || "Unavailable"}</dd>
            <dt>Distribution</dt>
            <dd>{a.placements.join(", ") || "Unavailable"}</dd>
            <dt>CTA</dt>
            <dd>{a.cta || "Unavailable"}</dd>
            <dt>First observed here</dt>
            <dd>{observedDate(r.created_at)}</dd>
          </>
        )}
        <dt>Last retrieved</dt>
        <dd>
          <time dateTime={a.retrieved}>
            {new Date(a.retrieved).toLocaleString()}
          </time>
        </dd>
      </dl>
      <div className={css.links}>
        <a href={a.source} target="_blank" rel="noreferrer">
          View original ad ↗
        </a>
        {a.landing && (
          <a href={a.landing} target="_blank" rel="noreferrer">
            Landing page ↗
          </a>
        )}
        {!detail && <Link href={url}>Research details</Link>}
        {r.saved && <Link href={"/brands/campaigns/planner?"+new URLSearchParams({workspace:workspaceId,reference:r.id,...(campaignId ? {campaign:campaignId} : {})})}>Plan from this saved ad</Link>}
      </div>
      <div className={css.tools}>
        <button
          type="button"
          className={css.primary}
          disabled={busy || !canEdit}
          onClick={() => actions.campaign(r)}
        >
          {preparingCampaign ? "Saving reference…" : campaignId ? "Add to this campaign" : "Create My Campaign"}
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => actions.save(r, !r.saved)}
        >
          {r.saved ? "Unsave" : "Save reference"}
        </button>
        {!r.analysis && (
          <button
            type="button"
            disabled={busy}
            onClick={() => actions.analyze(r, "worksheet")}
          >
            Analyze
          </button>
        )}
        {detail && (
          <button
            type="button"
            disabled={busy || !live}
            onClick={() => actions.refresh(r)}
          >
            Retrieve details · {researchCost}
          </button>
        )}
      </div>
      {r.analysis && (
        <details open={detail || undefined} className={css.disclosure}>
          <summary>
            {r.analysis.kind === "ai"
              ? "AI interpretation"
              : "Research worksheet"}
          </summary>
          {r.analysis.kind === "ai" && (
            <p>
              Audience and pain-point labels are hypotheses based on the source
              text.
            </p>
          )}
          <dl className={css.facts}>
            {Object.entries(r.analysis.fields).map(([name, value]) => (
              <div className={css.pair} key={name}>
                <dt>{name} <small>· {["Creative format","Call to action"].includes(name) ? "Observed" : "Interpretation"}</small></dt>
                <dd>{value || "Insufficient source evidence"}</dd>
              </div>
            ))}
          </dl>
          <h4>Original creative direction</h4>
          <p>{r.analysis.direction}</p>
          <h4>Recommended experiments</h4>
          <ul>
            {r.analysis.experiments.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </details>
      )}
      {(r.analysis || detail) && ai && a.copy && (
        <button
          type="button"
          className={css.textBtn}
          disabled={busy}
          onClick={() => actions.analyze(r, "ai")}
        >
          Analyze source text with AI · {researchCost}
        </button>
      )}
      <details className={css.disclosure}>
        <summary>
          {r.collection ? "Board · " + r.collection : "Collection and notes"}
        </summary>
        <form
          key={JSON.stringify([r.collection, r.notes])}
          onSubmit={(e) => {
            e.preventDefault();
            const data = new FormData(e.currentTarget);
            actions.save(
              r,
              true,
              String(data.get("collection") || ""),
              String(data.get("notes") || ""),
            );
          }}
        >
          <label>
            Collection
            <input
              name="collection"
              maxLength={80}
              placeholder="e.g. Spring launch"
              defaultValue={r.collection}
            />
          </label>
          <label>
            Research notes
            <textarea
              name="notes"
              maxLength={2500}
              rows={3}
              defaultValue={r.notes}
            />
          </label>
          <button disabled={busy}>Save to board</button>
        </form>
      </details>
      {onCompare && (
        <label className={css.checkbox}>
          <input type="checkbox" checked={compare} onChange={onCompare} />
          Compare strategy
        </label>
      )}
    </article>
  );
}
