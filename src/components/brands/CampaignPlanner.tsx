"use client";
import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "./WorkspaceNavLink";
import {
  assetUrl,
  objectives,
  platforms,
  type Brief,
  type Kit,
} from "@/lib/brands/content";
import {
  defaultPackage,
  estimatePackage,
  parseScoreWeights,
  quantityLabels,
  type Creative,
  type Evidence,
  type PackageCounts,
  type PlanQuote,
  type PlannerInputs,
  type PlannerProduct,
  type StoredPlan,
} from "@/lib/brands/campaign-planner";
import {
  demandLanguages,
  demandMarkets,
  type DemandReport,
} from "@/lib/brands/demand";
import { workspaceHref } from "@/lib/brands/merchant-journey";
import css from "./Planner.module.css";

type Props = {
  workspace: string;
  products: PlannerProduct[];
  kit: Kit;
  canEdit: boolean;
  initialProduct: string;
  campaign: string;
  research: string;
  keyword: string;
  reference: string;
  season: string;
  occasion: string;
  country: string;
  language: string;
  category: string;
  relatedCategories: string;
  weights: string;
  quotes: PlanQuote[];
  complimentary: boolean;
};
type Options = {
  campaign: {
    name: string;
    product_id: string;
    brief: Brief;
    planner: StoredPlan | null;
    planner_revision: number;
  } | null;
  ads: { id: string; label: string }[];
  ai: boolean;
  paid: boolean;
};
const labels: Record<keyof Creative, string> = {
  concept: "Campaign concept",
  positioning: "Product positioning",
  direction: "Creative direction",
  hooks: "Advertising hooks",
  photography: "Photography requirements",
  video: "Video concepts",
  cta: "Call to action",
  formats: "Recommended formats",
  experiments: "Creative experiments",
  headlines: "Headlines",
  captions: "Captions",
};
const listKeys = new Set<keyof Creative>([
  "hooks",
  "photography",
  "video",
  "formats",
  "experiments",
  "headlines",
  "captions",
]);
const formatDate = (value: string) =>
  new Date(value).toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
async function json<T>(url: string, options?: RequestInit): Promise<T> {
  const response = await fetch(url, { cache: "no-store", ...options });
  const body = await response.json();
  if (!response.ok)
    throw new Error(body.error || "Could not complete this request.");
  return body as T;
}
function EvidenceDetails({ evidence }: { evidence: Evidence }) {
  return (
    <div className={css.grid}>
      {evidence.demand && (
        <div>
          <strong>Measured search demand</strong>
          <p>
            {evidence.demand.keyword} · {evidence.demand.country} ·{" "}
            {evidence.demand.language}
          </p>
          <p>
            {evidence.demand.volume?.toLocaleString() ?? "Unavailable"}{" "}
            estimated monthly searches ·{" "}
            {evidence.demand.intent || "Intent unavailable"}
          </p>
          <small>
            {evidence.demand.source} · retrieved{" "}
            {formatDate(evidence.demand.observedAt)}
            {evidence.demand.updatedAt &&
              " · provider updated " + formatDate(evidence.demand.updatedAt)}
          </small>
          {evidence.demand.growth && (
            <p>
              Six-month comparison · {evidence.demand.growth.percent}% (
              {evidence.demand.growth.from} to {evidence.demand.growth.through})
            </p>
          )}
          {evidence.demand.opportunity?.score != null && (
            <p>
              WearBrief planning score · {evidence.demand.opportunity.score} /
              100
            </p>
          )}
          {!!evidence.demand.related?.length && (
            <p>
              Related measured searches ·{" "}
              {evidence.demand.related.map((r) => r.keyword).join(", ")}
            </p>
          )}
        </div>
      )}
      {evidence.ad && (
        <div>
          <strong>Observed advertisement</strong>
          <p>
            {[evidence.ad.advertiser, evidence.ad.platform, evidence.ad.format]
              .filter(Boolean)
              .join(" · ")}
          </p>
          <small>
            Retrieved {formatDate(evidence.ad.observedAt)} ·{" "}
            <a href={evidence.ad.source} target="_blank" rel="noreferrer">
              Original advertisement
            </a>
          </small>
          <p>
            <strong>Creative interpretation</strong>{" "}
            {evidence.ad.interpretation}
          </p>
        </div>
      )}
    </div>
  );
}
export default function CampaignPlanner(props: Props) {
  const {
    workspace,
    products,
    kit,
    canEdit,
    initialProduct,
    campaign,
    research,
    keyword,
    reference,
    quotes,
    complimentary,
  } = props;
  const first = products.find((p) => p.id === initialProduct) || products[0];
  const [inputs, setInputs] = useState<PlannerInputs>({
    product: first?.id || "",
    name: first ? (first.name + " campaign").slice(0, 140) : "",
    country: Object.hasOwn(demandMarkets,props.country) ? demandMarkets[props.country as keyof typeof demandMarkets] : "United States",
    language: Object.hasOwn(demandLanguages,props.language) ? demandLanguages[props.language as keyof typeof demandLanguages] : "English",
    objective: "Product sales",
    platforms: kit.platforms.length ? kit.platforms : ["Instagram"],
    audience: kit.audience,
    offer: "",
    budget: "",
    style: kit.photography || "Editorial",
    research: research || null,
    keyword,
    reference: reference || null,
    category: props.category || first?.category || "",
    occasion: props.occasion,
    relatedCategories: props.relatedCategories,
    weights: parseScoreWeights(props.weights),
    season: ["winter", "spring", "summer", "autumn"].includes(props.season)
      ? (props.season as PlannerInputs["season"])
      : "",
  });
  const [quantities, setQuantities] = useState<PackageCounts>({
    ...defaultPackage,
  });
  const [creative, setCreative] = useState<Creative | null>(null),
    [evidence, setEvidence] = useState<Evidence>({ demand: null, ad: null });
  const [options, setOptions] = useState<Options | null>(null),
    [reports, setReports] = useState<DemandReport[]>([]);
  const [reportsError, setReportsError] = useState(false),
    [busy, setBusy] = useState(false),
    [notice, setNotice] = useState(""),
    [approved, setApproved] = useState(false);
  const [saved, setSaved] = useState(""),
    [revision, setRevision] = useState(-1),
    [reload, setReload] = useState(0);
  const [needsDraft, setNeedsDraft] = useState(false);
  const id = useRef(campaign),
    mutation = useRef(""),
    aiKey = useRef("");
  const currentProduct = products.find((p) => p.id === inputs.product);
  const selectedReport = reports.find((r) => r.id === inputs.research);
  const estimate = estimatePackage(quantities, quotes, complimentary);
  const href = (path: string, extras?: Record<string, string>) =>
    workspaceHref(path, workspace, extras);
  useEffect(() => {
    const abort = new AbortController();
    const signal = abort.signal;
    const params = new URLSearchParams({ workspace });
    if (campaign) params.set("campaign", campaign);
    if (research) params.set("research", research);
    json<Options & { selectedReport?: DemandReport | null }>(
      "/api/brands/planner?" + params,
      { signal },
    )
      .then((value) => {
        if (signal.aborted) return;
        setOptions(value);
        if (value.selectedReport) {
          const report = value.selectedReport;
          setReports((old) => [
            report,
            ...old.filter((r) => r.id !== report.id),
          ]);
          setInputs((old) => ({
            ...old,
            keyword:
              keyword ||
              report.seed?.keyword ||
              report.related[0]?.keyword ||
              "",
            country: demandMarkets[report.country],
            language: demandLanguages[report.language],
          }));
        }
        const row = value.campaign;
        if (row) {
          setRevision(row.planner_revision);
          setSaved(campaign);
          if (row.planner) {
            setInputs((old) => ({ ...old, ...row.planner!.inputs }));
            setQuantities(row.planner.quantities);
            setCreative(row.planner.creative);
            setEvidence(row.planner.evidence);
          } else
            setInputs((old) => ({
              ...old,
              product: row.product_id,
              name: row.name,
              country: row.brief.country || old.country,
              language: row.brief.language,
              objective: row.brief.objective,
              platforms: [row.brief.platform],
              audience: row.brief.audience,
              offer: row.brief.offer,
              style: row.brief.style,
            }));
        }
      })
      .catch((error) => {
        if (!signal.aborted) setNotice(error.message);
      });
    json<{ reports: DemandReport[] }>(
      "/api/brands/demand?" + new URLSearchParams({ workspace }),
      { signal },
    )
      .then((v) => {
        if (!signal.aborted) {
          setReports((old) => [
            ...v.reports,
            ...old.filter((r) => !v.reports.some((other) => other.id === r.id)),
          ]);
          setReportsError(false);
        }
      })
      .catch(() => {
        if (!signal.aborted) setReportsError(true);
      });
    return () => abort.abort();
  }, [workspace, campaign, research, keyword, reload]);
  function resetDraft() {
    setNeedsDraft(true);
    setApproved(false);
    setNotice("");
    mutation.current = "";
    aiKey.current = "";
  }
  function change<K extends keyof PlannerInputs>(k: K, v: PlannerInputs[K]) {
    resetDraft();
    setInputs((old) => ({ ...old, [k]: v }));
  }
  function changeCreative(k: keyof Creative, v: string) {
    setApproved(false);
    mutation.current = "";
    setCreative(
      (old) => old && { ...old, [k]: listKeys.has(k) ? v.split("\n") : v },
    );
  }
  async function action(kind: "draft" | "enhance" | "save") {
    if (!canEdit || busy) return;
    setBusy(true);
    setNotice("");
    try {
      id.current ||= crypto.randomUUID();
      const base = {
        workspace,
        inputs,
        quantities,
        campaign: id.current,
        action: kind,
      };
      const payload =
        kind === "save"
          ? {
              ...base,
              revision,
              approved,
              creative,
              mutation: (mutation.current ||= crypto.randomUUID()),
            }
          : kind === "enhance"
            ? {
                ...base,
                confirmCredits: 1,
                requestKey: (aiKey.current ||= crypto.randomUUID()),
              }
            : { ...base, ai: false };
      const result = await json<{
        id?: string;
        revision?: number;
        creative?: Creative;
        evidence?: Evidence;
      }>("/api/brands/planner", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (result.id) {
        setSaved(result.id);
        setRevision(result.revision!);
        setApproved(false);
        mutation.current = "";
        setNotice(
          "Campaign plan approved and saved. Choose a studio stage to begin.",
        );
      } else if (result.creative && result.evidence) {
        setCreative(result.creative);
        setEvidence(result.evidence);
        setApproved(false);
        setNeedsDraft(false);
        setNotice(
          "Review the draft and confirm the product claims before saving.",
        );
        mutation.current = "";
      }
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "The request failed.");
    } finally {
      setBusy(false);
    }
  }
  if (!products.length)
    return (
      <div className={css.panel}>
        <p>Add your product to continue with the selected campaign research.</p>
        {canEdit && (
          <Link
            className="brand-primary"
            href={href("products", {
              continue: "planner",
              ...(research ? { research, keyword } : {}),
              ...(reference ? { reference } : {}),
              ...(props.season ? { season: props.season } : {}),
              ...(props.occasion ? { occasion:props.occasion } : {}),
              ...(props.country ? { country:props.country } : {}),
              ...(props.language ? { language:props.language } : {}),
              ...(props.category ? { category: props.category } : {}),
              ...(props.relatedCategories
                ? { relatedCategories: props.relatedCategories }
                : {}),
              ...(props.weights ? { weights: props.weights } : {}),
            })}
          >
            Add product to campaign
          </Link>
        )}
      </div>
    );
  const disabled = !canEdit || busy || !options;
  return (
    <div className={css.panel}>
      <p>
        Turn a product, search-demand report and saved ad reference into a
        campaign you can review before spending generation credits.
      </p>
      {notice && (
        <p role="status" className={css.notice}>
          {notice}
        </p>
      )}
      {!options && notice && (
        <button
          className="brand-plain"
          onClick={() => {
            setNotice("");
            setReload((r) => r + 1);
          }}
        >
          Retry loading planner
        </button>
      )}
      {!canEdit && (
        <p className={css.note}>Ask a workspace editor to change this plan.</p>
      )}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void action("draft");
        }}
        className={css.panel}
      >
        <section>
          <h2>Campaign brief</h2>
          <fieldset disabled={disabled} className={css.grid}>
            <label>
              Product
              <select
                value={inputs.product}
                disabled={!!saved || !!campaign}
                onChange={(e) => {
                  const p = products.find((row) => row.id === e.target.value)!;
                  change("product", p.id);
                  setInputs((old) => ({
                    ...old,
                    name: (p.name + " campaign").slice(0, 140),
                  }));
                }}
              >
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Campaign name
              <input
                required
                maxLength={140}
                value={inputs.name}
                onChange={(e) => change("name", e.target.value)}
              />
            </label>
            <label>
              Target market
              <input
                required
                maxLength={160}
                value={inputs.country}
                onChange={(e) => change("country", e.target.value)}
              />
            </label>
            <label>
              Language
              <input
                required
                maxLength={160}
                value={inputs.language}
                onChange={(e) => change("language", e.target.value)}
              />
            </label>
            <label>
              Objective
              <select
                value={inputs.objective}
                onChange={(e) =>
                  change("objective", e.target.value as Brief["objective"])
                }
              >
                {objectives.map((t) => (
                  <option key={t}>{t}</option>
                ))}
              </select>
            </label>
            <label>
              Verified promotion
              <input
                maxLength={160}
                value={inputs.offer}
                onChange={(e) => change("offer", e.target.value)}
              />
            </label>
            <label>
              Customer description
              <textarea
                maxLength={800}
                value={inputs.audience}
                onChange={(e) => change("audience", e.target.value)}
              />
            </label>
            <label>
              Creative style
              <input
                maxLength={160}
                value={inputs.style}
                onChange={(e) => change("style", e.target.value)}
              />
            </label>
            <label>
              Campaign season
              <select
                value={inputs.season}
                onChange={(e) =>
                  change("season", e.target.value as PlannerInputs["season"])
                }
              >
                <option value="">Any season</option>
                {["winter", "spring", "summer", "autumn"].map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </label>
            <label>Campaign occasion<input value={inputs.occasion} maxLength={160} onChange={e=>change("occasion",e.target.value)} placeholder="Occasion and launch date"/></label>
            <label>
              Planning category
              <input
                value={inputs.category}
                maxLength={160}
                onChange={(e) => change("category", e.target.value)}
              />
            </label>
            <label>
              Related product categories
              <input
                value={inputs.relatedCategories}
                maxLength={200}
                onChange={(e) => change("relatedCategories", e.target.value)}
              />
            </label>
            <label>
              Media budget assumption
              <input
                maxLength={160}
                value={inputs.budget}
                onChange={(e) => change("budget", e.target.value)}
                placeholder="e.g. £250 over one week"
              />
            </label>
          </fieldset>
          <div className={css.row}>
            {currentProduct?.asset_id && (
              <Image
                className={css.preview}
                unoptimized
                src={assetUrl(workspace, currentProduct.asset_id)}
                width={72}
                height={84}
                alt={currentProduct.name}
              />
            )}
            <div>
              <strong>{kit.name || "Workspace brand kit"}</strong>
              <p>
                {currentProduct?.asset_id
                  ? "Original product photo linked"
                  : "Attach a source photo in the product library before generating."}
              </p>
            </div>
            <Link href={href("brand-kit")}>View brand kit</Link>
          </div>
          <fieldset disabled={disabled}>
            <legend>Advertising platforms</legend>
            <div className={css.row}>
              {platforms.map((p) => (
                <label key={p} className={css.check}>
                  <input
                    type="checkbox"
                    checked={inputs.platforms.includes(p)}
                    onChange={(e) =>
                      change(
                        "platforms",
                        e.target.checked
                          ? [...inputs.platforms, p]
                          : inputs.platforms.filter((v) => v !== p),
                      )
                    }
                  />
                  {p}
                </label>
              ))}
            </div>
          </fieldset>
        </section>
        <section>
          <h2>Research sources</h2>
          <div className={css.grid}>
            <label>
              Demand report
              <select
                disabled={disabled}
                value={inputs.research || ""}
                onChange={(e) => {
                  const r = reports.find((v) => v.id === e.target.value);
                  resetDraft();
                  setInputs((old) => ({
                    ...old,
                    research: r?.id || null,
                    keyword: r?.seed?.keyword || r?.related[0]?.keyword || "",
                    ...(r
                      ? {
                          country: demandMarkets[r.country],
                          language: demandLanguages[r.language],
                        }
                      : {}),
                  }));
                }}
              >
                <option value="">No report</option>
                {inputs.research && !selectedReport && (
                  <option value={inputs.research}>Linked demand report</option>
                )}
                {reports.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.keyword} · {r.country} · {formatDate(r.observedAt)}
                  </option>
                ))}
              </select>
            </label>
            {selectedReport && (
              <label>
                Measured keyword
                <select
                  disabled={disabled}
                  value={inputs.keyword}
                  onChange={(e) => change("keyword", e.target.value)}
                >
                  {[selectedReport.seed, ...selectedReport.related]
                    .filter((r) => !!r)
                    .map((r) => (
                      <option key={r.keyword}>{r.keyword}</option>
                    ))}
                </select>
              </label>
            )}
            <label>
              Saved AdRadar reference
              <select
                disabled={disabled || !options?.paid}
                value={inputs.reference || ""}
                onChange={(e) => change("reference", e.target.value || null)}
              >
                <option value="">No ad reference</option>
                {inputs.reference &&
                  !options?.ads.some((r) => r.id === inputs.reference) && (
                    <option value={inputs.reference}>
                      Linked ad reference
                    </option>
                  )}
                {options?.ads.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.label}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div className={css.row}>
            <Link href={href("intelligence/demand")}>Explore Demand Radar</Link>
            <Link href={href("intelligence/saved")}>Open saved ads</Link>
          </div>
          {reportsError && (
            <p className={css.note}>
              Demand history is temporarily unavailable.
            </p>
          )}
        </section>
        <section>
          <h2>Campaign package</h2>
          <p>
            Choose the deliverables to plan. Photography and video run
            individually after you review and confirm a studio quote.
          </p>
          <fieldset disabled={disabled} className={css.counts}>
            {(Object.keys(quantityLabels) as (keyof PackageCounts)[]).map(
              (k) => (
                <label key={k}>
                  {quantityLabels[k]}
                  <input
                    required
                    type="number"
                    min={0}
                    max={12}
                    value={quantities[k]}
                    onChange={(e) => {
                      resetDraft();
                      setQuantities((old) => ({
                        ...old,
                        [k]: Number(e.target.value),
                      }));
                    }}
                  />
                </label>
              ),
            )}
          </fieldset>
          <p>
            <strong>
              {estimate.total === null
                ? "Credit estimate unavailable"
                : `Estimated total · ${estimate.total} generation credits`}
            </strong>
          </p>
          {estimate.lines.map((line) => (
            <small key={line.quote?.key}>
              {line.count} × {line.quote?.label || "Studio model"} ·{" "}
              {complimentary
                ? "complimentary"
                : (line.quote?.credits ?? "unknown") + " credits each"}
              {line.quote?.reason && " · " + line.quote.reason}
            </small>
          ))}
          <small>
            Ads, carousels and copy reuse approved work. Each studio shows its
            current price before generation. The standard editable draft is in
            English. An AI rewrite sends the campaign text and selected research observations to Gemini in the requested campaign language.
          </small>
          {canEdit && (
            <div className={css.row}>
              <button
                disabled={
                  disabled ||
                  !inputs.platforms.length ||
                  !Object.values(quantities).some(Boolean)
                }
                className="brand-primary"
              >
                {busy
                  ? "Working…"
                  : creative
                    ? "Replace with updated draft"
                    : "Draft campaign plan"}
              </button>
              {options?.ai && (
                <button
                  type="button"
                  disabled={disabled || !creative}
                  className="brand-plain"
                  onClick={() => void action("enhance")}
                >
                  Request AI rewrite ·{" "}
                  {complimentary ? "complimentary" : "1 research credit"}
                </button>
              )}
            </div>
          )}
        </section>
      </form>
      {creative && (
        <section>
          <h2>Review your creative brief</h2>
          {(evidence.ad || evidence.demand) && (
            <EvidenceDetails evidence={evidence} />
          )}
          {evidence.demand && (
            <p className={css.note}>
              Research market · {evidence.demand.country} (
              {evidence.demand.language}). Campaign destination ·{" "}
              {inputs.country} ({inputs.language}). Apply the measured figures
              only to their source market.
            </p>
          )}
          <p className={css.note}>
            Edit list items one per line. Include three to five advertising
            hooks.
          </p>
          <fieldset disabled={disabled} className={css.grid}>
            {(Object.keys(labels) as (keyof Creative)[]).map((k) => (
              <label key={k}>
                {labels[k]}
                <textarea
                  value={
                    Array.isArray(creative[k])
                      ? creative[k].join("\n")
                      : creative[k]
                  }
                  onChange={(e) => changeCreative(k, e.target.value)}
                />
              </label>
            ))}
          </fieldset>
          {needsDraft && (
            <p role="status" className={css.notice}>
              Your campaign inputs changed. Review the existing edits here
              before replacing the draft above.
            </p>
          )}
          {canEdit && (
            <>
              <label className={css.check}>
                <input
                  type="checkbox"
                  checked={approved}
                  disabled={busy || needsDraft}
                  onChange={(e) => setApproved(e.target.checked)}
                />
                I approve this brief, copy and the product claims for this
                campaign.
              </label>
              <button
                className="brand-primary"
                disabled={!approved || disabled || needsDraft}
                onClick={() => void action("save")}
              >
                Save approved campaign plan
              </button>
            </>
          )}
        </section>
      )}
      {saved && (
        <section>
          <h2>Continue your campaign</h2>
          <div className={css.row}>
            <Link
              className="brand-primary"
              href={href("campaigns", { campaign: saved })}
            >
              Campaign overview and downloads
            </Link>
            {canEdit && (
              <Link
                className="brand-plain"
                href={href("studio/photography", { campaign: saved })}
              >
                Photograph product
              </Link>
            )}
          </div>
        </section>
      )}
    </div>
  );
}
