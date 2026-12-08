"use client";
import {
  Fragment,
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import Link from "next/link";
import {
  backdrops,
  compositions,
  lights,
  motions,
  photoStyles,
  ratios,
  reviewCategories,
  isAdvancedModel,
  type GarmentReview,
  type StudioQuote,
  type PublicJob,
  type ModelKey,
  type StudioMode,
  type StudioBatch,
} from "@/lib/brands/fal-contract";
import { assetUrl, isCampaignPhoto, type Asset } from "@/lib/brands/content";
import { workspaceHref } from "@/lib/brands/merchant-journey";
import { PhotoCampaignActions } from "./PhotoCampaignActions";
import {
  ProductBatch,
  ReferenceLibrary,
  getProfile,
} from "./GenerationStudioExtras";
import styles from "./GenerationStudio.module.css";

type Props = {
  workspaceId: string;
  products: { id: string; name: string; asset_id?: string | null }[];
  assets: Asset[];
  mode?: StudioMode;
  campaignId?: string;
  initialProductId?: string;
  initialSourceId?: string;
  initialModelId?: string;
  initialStyle?: string;
  allowBatch?: boolean;
};
type History = {
  quotes: StudioQuote[];
  jobs: PublicJob[];
  generationCredits?: number;
  complimentary?: boolean;
};
async function request<T>(url: string, options?: RequestInit): Promise<T> {
  const response = await fetch(url, { cache: "no-store", ...options });
  const body = await response.json();
  if (!response.ok)
    throw new Error(body.error || "Request unavailable. Please try again.");
  return body as T;
}
function dropdown(
  label: string,
  name: string,
  options: readonly string[],
  initial?: string,
) {
  return (
    <label>
      {label}
      <select name={name} defaultValue={initial}>
        {options.map((option) => (
          <option key={option}>{option}</option>
        ))}
      </select>
    </label>
  );
}
const statusText: Record<string, string> = {
  queued: "Queued",
  processing: "Processing",
  completed: "Completed",
  failed: "Failed",
  requires_reconciliation: "Under review",
};

export default function GenerationStudio({
  workspaceId,
  products,
  assets,
  mode = "photography",
  campaignId,
  initialProductId,
  initialSourceId,
  initialModelId,
  initialStyle,
  allowBatch = false,
}: Props) {
  const video = mode === "video";
  const router = useRouter();
  const [productId, setProduct] = useState(
    initialProductId || products[0]?.id || "",
  );
  const [source, setSource] = useState(initialSourceId || "");
  const [modelKey, setModel] = useState<ModelKey>(
    video ? "video-standard" : "standard",
  );
  const [talent, setTalent] = useState(initialModelId ? "My reference model" : "Garment only");
  const [referenceId, setReference] = useState(initialModelId ?? "");
  const [batch, setBatch] = useState<StudioBatch | null>(null);
  const [batchDone, setBatchDone] = useState<string[]>([]);
  const [history, setHistory] = useState<History>({ quotes: [], jobs: [] });
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const locked = useRef(false);
  const [error, setError] = useState("");
  const [reviewId, setReview] = useState("");
  const pending = useRef<{ signature: string; key: string } | null>(null);
  const form = useRef<HTMLFormElement>(null);
  const product = products.find((item) => item.id === productId);
  const quote = history.quotes.find((item) => item.key === modelKey);
  const needsModel = !!quote?.requiresModel || talent === "My reference model";
  const stills = product ? assets.filter(item => isCampaignPhoto(item, product, campaignId)) : [];
  const sourceId = video
    ? source ? stills.find(s => s.id === source)?.id : stills[0]?.id
    : product?.asset_id;
  const models = assets.filter(
    (item) =>
      item.kind === "model" ||
      (item.kind === "image" &&
        item.approved &&
        item.metadata?.syntheticModel === true &&
        getProfile(item)),
  );
  const preferred =
    !video && needsModel
      ? getProfile(models.find((item) => item.id === referenceId))
      : undefined;
  const batchChoices = batch
    ? products.filter(
        (item) =>
          batch.productIds.includes(item.id) && !batchDone.includes(item.id),
      )
    : products;
  const jobs = history.jobs.filter(item => !isAdvancedModel(item.modelKey) && item.video === video && (!campaignId || item.campaignId === campaignId));
  const review = jobs.find((item) => item.id === reviewId) ?? jobs[0];
  const output = review?.assetId;
  const outputCampaign = review?.campaignId || campaignId;
  const isApproved =
    !!output &&
    (review?.approved ?? !!assets.find((item) => item.id === output)?.approved);
  const refUrl = (id: string) => assetUrl(workspaceId, id);
  const listUrl =
    "/api/brands/generate?" + new URLSearchParams({
      workspace: workspaceId, ...(campaignId ? { campaign: campaignId } : {}),
    });
  async function reload() {
    setHistory(await request<History>(listUrl));
  }
  useEffect(() => {
    let alive = true;
    if (!workspaceId) return;
    request<History>(listUrl)
      .then((data) => {
        if (alive) setHistory(data);
      })
      .catch((e: Error) => {
        if (alive) setError(e.message);
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [workspaceId, listUrl]);
  const activeId = jobs.find(
    (job) => job.state === "processing" || job.state === "queued",
  )?.id;
  const updateJob = useCallback((job: PublicJob) => {
    setHistory((old) => ({
      ...old,
      jobs: [job, ...old.jobs.filter((item) => item.id !== job.id)].sort(
        (a, b) => b.createdAt.localeCompare(a.createdAt),
      ),
    }));
  }, []);
  const poll = useCallback(
    async (id: string) => {
      const { job } = await request<{ job: PublicJob }>(
        "/api/brands/generate",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "refresh", workspaceId, jobId: id }),
        },
      );
      updateJob(job);
    },
    [workspaceId, updateJob],
  );
  useEffect(() => {
    if (!activeId) return;
    let polling = false;
    const interval = window.setInterval(() => {
      if (polling || document.visibilityState !== "visible") return;
      polling = true;
      poll(activeId)
        .catch(() => {})
        .finally(() => {
          polling = false;
        });
    }, 12000);
    return () => window.clearInterval(interval);
  }, [activeId, poll]);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!quote?.enabled || locked.current) return;
    locked.current = true;
    setBusy(true);
    setError("");
    const fd = new FormData(event.currentTarget);
    const value = (name: string) => String(fd.get(name) ?? "");
    const payload = {
      workspaceId,
      productId,
      campaignId,
      batch: batch ?? undefined,
      model: modelKey,
      quantity: 1,
      sourceAssetId: video ? sourceId : undefined,
      modelAssetId: !video && needsModel ? value("modelAsset") : undefined,
      style: value("style") || undefined,
      background: value("background") || undefined,
      lighting: value("lighting") || undefined,
      composition: value("composition") || undefined,
      ratio: value("ratio") || undefined,
      motion: value("motion") || undefined,
      talent:
        !video && needsModel
          ? "My reference model"
          : !video
            ? talent
            : undefined,
      rightsConfirmed: fd.has("rights"),
      confirmPremium: fd.has("premium"),
      confirmVideo: fd.has("video"),
      confirmBatch: fd.has("batch"),
      confirmUsd: quote.estimatedUsd,
      confirmCredits: quote.credits,
    };
    const signature = JSON.stringify(payload);
    const storageKey = "wearit:brand-request:" + workspaceId;
    try {
      try {
        pending.current ??= JSON.parse(
          sessionStorage.getItem(storageKey) || "null",
        );
      } catch {}
      if (!pending.current || pending.current.signature !== signature)
        pending.current = { signature, key: crypto.randomUUID() };
      try {
        sessionStorage.setItem(storageKey, JSON.stringify(pending.current));
      } catch {}
      const { job } = await request<{ job: PublicJob }>(
        "/api/brands/generate",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ...payload, requestKey: pending.current.key }),
        },
      );
      updateJob(job);
      setReview(job.id);
      pending.current = null;
      if (batch) {
        const done = [...batchDone, productId];
        setBatchDone(done);
        setProduct(batch.productIds.find((id) => !done.includes(id)) || "");
      }
      try {
        sessionStorage.removeItem(storageKey);
      } catch {}
      for (const box of form.current?.querySelectorAll<HTMLInputElement>(
        'input[type="checkbox"]',
      ) ?? [])
        box.checked = false;
      try {
        await reload();
      } catch {
        /* The submitted job remains visible if a balance refresh fails. */
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Generation unavailable.");
    } finally {
      locked.current = false;
      setBusy(false);
    }
  }
  async function reviewGarment(command: Record<string, string>) {
    if (!output || !review || locked.current) return;
    locked.current = true;
    setBusy(true);
    setError("");
    try {
      const changed = await request<{
        approved: boolean;
        review: GarmentReview | null;
      }>(refUrl(output), {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(command),
      });
      updateJob({ ...review, ...changed });
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Review could not be saved.");
    } finally {
      locked.current = false;
      setBusy(false);
    }
  }
  if (!workspaceId)
    return (
      <section className={styles.panel}>
        <h2>{video ? "Video studio" : "Photography studio"}</h2>
        <p>
          Create a workspace to select a product and see its generation price.
        </p>
      </section>
    );
  return (
    <div className={styles.studio}>
      <form className={styles.panel} onSubmit={submit} ref={form}>
        <fieldset className={styles.controls} disabled={busy}>
          <h2>{video ? "Create a product film" : "New product photograph"}</h2>
          {allowBatch && !video && !campaignId && (
            <ProductBatch
              products={products}
              batch={batch}
              done={batchDone}
              onChange={(next) => {
                setBatch(next);
                setBatchDone([]);
                setProduct(next?.productIds[0] ?? products[0]?.id ?? "");
              }}
            />
          )}
          <div className={styles.fields}>
            <label>
              Product
              <select
                required
                value={productId}
                onChange={(e) => {
                  setProduct(e.target.value);
                  setSource("");
                }}
                disabled={!!campaignId && !!initialProductId}
              >
                {!products.length && (
                  <option value="">Add a product first</option>
                )}
                {batch && batchDone.length === batch.productIds.length && (
                  <option value="">All batch items submitted</option>
                )}
                {batchChoices.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Generation model
              <select
                value={modelKey}
                onChange={(e) => setModel(e.target.value as ModelKey)}
              >
                {history.quotes
                  .filter(
                    (item) => item.mode === mode && item.key !== "concept" && !isAdvancedModel(item.key),
                  )
                  .map((item) => (
                    <option key={item.key} value={item.key}>
                      {item.label}
                      {item.minimumPlan === "pro" ? " · Pro / Max" : ""}
                    </option>
                  ))}
              </select>
            </label>
            {video ? (
              <>
                <label>
                  Approved starting image
                  <select
                    value={sourceId || ""}
                    onChange={(e) => setSource(e.target.value)}
                    required
                  >
                    {!stills.length && (
                      <option value="">Approve a product image first</option>
                    )}
                    {stills.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.name}
                      </option>
                    ))}
                  </select>
                </label>
                {dropdown("Camera movement", "motion", motions)}
              </>
            ) : (
              <>
                {!quote?.requiresModel && (
                  <Fragment key={referenceId}>
                    {dropdown(
                      "Photography style",
                      "style",
                      photoStyles,
                      preferred?.style ||
                        photoStyles.find((style) => style === initialStyle) ||
                        "Catalog",
                    )}
                    <label>
                      Subject
                      <select
                        value={talent}
                        onChange={(e) => setTalent(e.target.value)}
                      >
                        {[
                          "Garment only",
                          "Synthetic adult model",
                          "My reference model",
                        ].map((item) => (
                          <option key={item}>{item}</option>
                        ))}
                      </select>
                    </label>
                    {dropdown(
                      "Background",
                      "background",
                      backdrops,
                      preferred?.background,
                    )}
                    {dropdown(
                      "Lighting",
                      "lighting",
                      lights,
                      preferred?.lighting,
                    )}
                    {dropdown(
                      "Composition",
                      "composition",
                      compositions,
                      preferred?.composition,
                    )}
                    {dropdown(
                      "Aspect ratio",
                      "ratio",
                      ratios,
                      preferred?.ratio || "4:5",
                    )}
                  </Fragment>
                )}
                {needsModel && (
                  <label>
                    Authorized model reference
                    <select
                      name="modelAsset"
                      required
                      value={referenceId}
                      onChange={(e) => setReference(e.target.value)}
                    >
                      <option value="">Select a reference model</option>
                      {models.map((item) => (
                        <option key={item.id} value={item.id}>
                          {getProfile(item)?.name || item.name}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
              </>
            )}
          </div>
          {video && (
            <p className={styles.hint}>
              The film follows the starting image’s framing. Use a vertical
              image for 9:16.
            </p>
          )}
          <div className={styles.cost} aria-live="polite">
            {quote ? (
              <>
                <strong>
                  {history.complimentary ? "Complimentary admin test" :
                    `${quote.credits ?? "—"} generation ${quote.credits === 1 ? "credit" : "credits"}`}
                </strong>
                <span>
                  1 {video ? "five-second film" : "image"} · Estimated provider
                  cost{" "}
                  {"$" +
                    quote.estimatedUsd.toFixed(
                      quote.estimatedUsd === 0.0398
                        ? 4
                        : quote.estimatedUsd === 0.075
                          ? 3
                          : 2,
                    )}
                </span>
              </>
            ) : (
              <span>
                {loading
                  ? "Loading generation prices…"
                  : "Generation prices unavailable."}
              </span>
            )}
          </div>
          {quote?.reason && <p>{quote.reason}</p>}
          {!history.complimentary && history.generationCredits !== undefined && (
            <p className={styles.hint}>
              Workspace balance · {history.generationCredits} generation credits
            </p>
          )}
          {quote?.enabled && (
            <div className={styles.checks} key={modelKey}>
              <label>
                <input type="checkbox" name="rights" required />I have
                permission to send these images to fal for this generation
                {history.complimentary ? "." : " and spend the credits shown."}
              </label>
              {quote.premium && (
                <label>
                  <input type="checkbox" name="premium" required />I confirm the
                  premium model and its price.
                </label>
              )}
              {video && (
                <label>
                  <input type="checkbox" name="video" required />
                  Generate one five-second video from this approved still.
                </label>
              )}
              {batch && (
                <label>
                  <input type="checkbox" name="batch" required />
                  Confirm this batch item. Generate only the selected product
                  now.
                </label>
              )}
            </div>
          )}
          <button
            className={styles.primary}
            disabled={
              busy ||
              !quote?.enabled ||
              !sourceId ||
              (!video && needsModel && !models.length)
            }
          >
            {busy
              ? "Working…"
              : video
                ? "Generate film"
                : "Generate photograph"}
          </button>
        </fieldset>
      </form>
      <section className={styles.panel}>
        <h2>{review ? "Review generation" : "Source preview"}</h2>
        {error && (
          <p role="alert" className={styles.error}>
            {error}
          </p>
        )}
        {review && (
          <p className={styles.hint} role="status">
            {review.title} · {review.model} · {statusText[review.state]}
            {review.statusDetail && " · " + review.statusDetail}
          </p>
        )}
        <div className={styles.comparison}>
          {(review?.sourceId || sourceId) && (
            <figure>
              <Image
                unoptimized
                width={480}
                height={600}
                src={refUrl((review?.sourceId || sourceId)!)}
                alt="Original product reference"
              />
              <figcaption>Source photograph</figcaption>
            </figure>
          )}
          {output && (
            <figure>
              {video ? (
                <video
                  src={refUrl(output)}
                  controls
                  playsInline
                  preload="metadata"
                  aria-label="Generated product film"
                />
              ) : (
                <Image
                  unoptimized
                  width={480}
                  height={600}
                  src={refUrl(output)}
                  alt="Generated product photograph for review"
                />
              )}
              <figcaption>
                {isApproved ? "Approved output" : "Awaiting merchant approval"}
              </figcaption>
            </figure>
          )}
        </div>
        {!review && !sourceId && (
          <p>Add a product with a photograph to start.</p>
        )}
        {output && (
          <div className={styles.actions}>
            {isApproved ? (
              <>
              <a
                className={styles.primary}
                href={refUrl(output) + "&download=1"}
              >
                Download {video ? "MP4" : "JPEG"}
              </a>
              {!video && <PhotoCampaignActions workspace={workspaceId} photo={output} campaign={outputCampaign} />}
              {outputCampaign && (
                <Link href={workspaceHref("campaigns", workspaceId, { campaign: outputCampaign })}>
                  Open campaign package
                </Link>
              )}
              </>
            ) : (
              <>
                <p>
                  Check the color, pattern, logo and garment details against
                  your source.
                </p>
                <button
                  className={styles.primary}
                  onClick={() =>
                    reviewGarment(
                      review?.review?.status === "open"
                        ? { action: "resolve", reviewId: review.review.id }
                        : { action: "approve" },
                    )
                  }
                  disabled={busy}
                >
                  {review?.review?.status === "open"
                    ? "Resolve issue and approve"
                    : "Approve for publication"}
                </button>
              </>
            )}
            {review?.review && (
              <p role="status">
                Garment issue{" "}
                {review.review.status === "open"
                  ? "awaiting review"
                  : "resolved"}{" "}
                · {review.review.category}
                {review.review.note && " · " + review.review.note}
              </p>
            )}
            {review?.review?.status !== "open" && (
              <details key={output} className={styles.report}>
                <summary>Report a garment discrepancy</summary>
                <form
                  onSubmit={(event) => {
                    event.preventDefault();
                    const fields = new FormData(event.currentTarget);
                    void reviewGarment({
                      action: "flag",
                      category: String(fields.get("category")),
                      note: String(fields.get("note") || ""),
                    });
                  }}
                >
                  <label>
                    Which detail changed?
                    <select name="category">
                      {reviewCategories.map((v) => (
                        <option key={v}>{v}</option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Review note (optional)
                    <textarea name="note" maxLength={500} rows={2} />
                  </label>
                  <p>
                    Reporting pauses approval for this output and campaigns
                    using it. Review the source before approving again.
                  </p>
                  <button className={styles.secondary} disabled={busy}>
                    Save garment report
                  </button>
                </form>
              </details>
            )}
          </div>
        )}
        {review &&
          ["processing", "queued", "requires_reconciliation"].includes(
            review.state,
          ) && (
            <button
              type="button"
              className={styles.secondary}
              disabled={busy}
              onClick={() => {
                setError("");
                setBusy(true);
                poll(review.id)
                  .catch((e) => setError(e.message))
                  .finally(() => setBusy(false));
              }}
            >
              Check status
            </button>
          )}
        <div className={styles.history}>
          <h3>Generation history</h3>
          {jobs.length > 0 ? (
            <ul>
              {jobs.map((job) => (
                <li key={job.id}>
                  <button
                    type="button"
                    aria-pressed={review?.id === job.id}
                    onClick={() => setReview(job.id)}
                  >
                    <strong>{job.title}</strong>
                    <span>
                      {statusText[job.state]} · {job.model}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p>
              {loading
                ? "Loading history…"
                : "Your completed and pending jobs will appear here."}
            </p>
          )}
          <button
            type="button"
            className={styles.secondary}
            onClick={() => reload().catch((e) => setError(e.message))}
          >
            Refresh history
          </button>
        </div>
        {!video && <>
          <ReferenceLibrary workspace={workspaceId} assets={assets} />
          <Link className="brand-plain" href={workspaceHref("studio/brand-models", workspaceId)}>Create a brand model</Link>
        </>}
      </section>
    </div>
  );
}
