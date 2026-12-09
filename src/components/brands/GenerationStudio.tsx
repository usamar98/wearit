"use client";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import Link from "./WorkspaceNavLink";
import {
  backdrops,
  compositions,
  lights,
  motions,
  isAdvancedModel,
  isFashionFilmModel,
  findStudioQuote,
  photoStyles,
  supportsPhotoReference,
  ratios,
  reviewCategories,
  type GarmentReview,
  type StudioQuote,
  type PublicJob,
  type ModelKey,
  type StudioMode,
  type StudioBatch,
  type ModelProfile,
} from "@/lib/brands/fal-contract";
import { assetUrl, isCampaignPhoto, type Asset } from "@/lib/brands/content";
import { deskFormatLabels, isDeskVideo, type CampaignDeskChoices } from "@/lib/brands/campaign-desk-options";
import { saveWorkspace, workspaceHref } from "@/lib/brands/merchant-journey";
import { PhotoCampaignActions } from "./PhotoCampaignActions";
import {
  ProductBatch,
  ReferenceLibrary,
  getProfile,
} from "./GenerationStudioExtras";
import styles from "./GenerationStudio.module.css";
import { getMotionPreset, motionRecommendation } from "@/lib/brands/motion-presets";
import { planMiniMaxAd } from "@/lib/brands/minimax-ad";
import {
  defaultFashionFilmScript,
  fashionFilmDuration,
  fashionFilmInputError,
  fashionFilmPresets,
  type FashionFilmDirection,
} from "@/lib/brands/fashion-film";
import { FilmFormatPicker, FilmStoryboard, MiniMaxBrief, type FilmFormat } from "./FilmStoryboard";

const formatGenerationCost = new Intl.NumberFormat("en-US", {
  style: "currency", currency: "USD", minimumFractionDigits: 2, maximumFractionDigits: 4,
});

type Props = {
  workspaceId: string;
  products: { id: string; name: string; asset_id?: string | null }[];
  assets: Asset[];
  mode?: StudioMode;
  campaignId?: string;
  desk?: CampaignDeskChoices;
  initialProductId?: string;
  initialSourceId?: string;
  initialModelId?: string;
  initialVideoFormat?: string;
  initialStyle?: string;
  allowBatch?: boolean;
  pricing?: Omit<History, "jobs">;
};
type History = {
  quotes: StudioQuote[];
  jobs: PublicJob[];
  generationCredits?: number;
  complimentary?: boolean;
};
class StudioRequestError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}
async function request<T>(url: string, options?: RequestInit): Promise<T> {
  const response = await fetch(url, { cache: "no-store", ...options });
  const body = await response.json();
  if (!response.ok)
    throw new StudioRequestError(body.error || "Request unavailable. Please try again.", response.status);
  return body as T;
}
const statusText: Record<string, string> = {
  queued: "Queued",
  processing: "Processing",
  completed: "Completed",
  failed: "Failed",
  requires_reconciliation: "Under review",
};

type ShotSettings = Omit<ModelProfile, "name">;
const setups = [
  { name: "Catalog flat lay", talent: "Garment only", settings: { style: "Catalog", background: "Warm ivory seamless", lighting: "Studio softbox", composition: "Flat lay", ratio: "1:1" } },
  { name: "On-model lookbook", talent: "Synthetic adult model", settings: { style: "On-model", background: "Cool grey studio", lighting: "Soft daylight", composition: "Full-length portrait", ratio: "4:5" } },
  { name: "Fabric detail", talent: "Garment only", settings: { style: "Product close-up", background: "Warm ivory seamless", lighting: "Window light", composition: "Detail crop", ratio: "4:5" } },
  { name: "Campaign hero", talent: "Synthetic adult model", settings: { style: "Website hero", background: "Indoor daylight", lighting: "Window light", composition: "Full-length portrait", ratio: "16:9" } },
] as const satisfies readonly { name: string; talent: string; settings: ShotSettings }[];
const setupExamples = {
  "Catalog flat lay": "/studio-scroll/knit-flat.webp",
  "On-model lookbook": "/studio-scroll/knit-studio.webp",
  "Fabric detail": "/home-studio/garment-detail.webp",
  "Campaign hero": "/studio-scroll/knit-street.webp",
};

function openingShot(style?: string): ShotSettings {
  const preset = setups.find(setup => setup.settings.style === style && style !== "Catalog");
  return preset?.settings ?? {
    style: photoStyles.find(item => item === style) ?? "Catalog",
    background: backdrops[0], lighting: lights[0], composition: compositions[0], ratio: "4:5",
  };
}

export default function GenerationStudio({
  workspaceId,
  products,
  assets,
  mode = "photography",
  campaignId,
  desk,
  initialProductId,
  initialSourceId,
  initialModelId,
  initialVideoFormat,
  initialStyle,
  allowBatch = false,
  pricing,
}: Props) {
  const video = mode === "video";
  const videoDesk = desk && isDeskVideo(desk.format) ? desk : undefined;
  const openingStyle = desk && (initialModelId || videoDesk) ? "On-model" : initialStyle;
  const router = useRouter();
  const [productId, setProduct] = useState(
    initialProductId || products[0]?.id || "",
  );
  const [source, setSource] = useState(initialSourceId || "");
  const [motionName, setMotionName] = useState("Slow camera push-in");
  const motion = getMotionPreset(motionName);
  const suggestedMotion = motionRecommendation(motionName);
  const speakingDesk = videoDesk?.format === "talking-creator";
  const initialVideoModel = speakingDesk || initialVideoFormat === "product-intro" ? "video-fashion-film-audio"
    : videoDesk || initialVideoFormat === "minimax" ? "video-minimax"
    : initialVideoFormat === "clip" ? "video-standard" : "video-fashion-film";
  const [modelKey, setModel] = useState<ModelKey>(video ? initialVideoModel : "standard");
  const [filmDirection, setFilmDirection] = useState<FashionFilmDirection>(initialVideoModel === "video-fashion-film-audio" ? "product-intro" : "runway");
  const [spokenCopy, setSpokenCopy] = useState<string | null>(null);
  const [adPrompt, setAdPrompt] = useState(videoDesk ? videoDesk.prompt || "Use the campaign direction and finish with a clear view of the garment." : "");
  const [adDuration, setAdDuration] = useState(videoDesk?.duration ?? 15);
  const professional = video && isFashionFilmModel(modelKey);
  const customAd = modelKey === "video-minimax";
  const miniMaxPlan = customAd ? planMiniMaxAd(adDuration) : null;
  const quickClip = video && !professional && !customAd;
  const [talent, setTalent] = useState<string>(
    initialModelId ? "My reference model" : setups.find(setup => setup.settings.style === openingStyle)?.talent ?? "Garment only",
  );
  const [settings, setSettings] = useState<ShotSettings>(() => ({
    ...(getProfile(assets.find(asset => asset.id === initialModelId)) ?? openingShot(openingStyle)),
    ...(desk && { ratio: desk.ratio }),
  }));
  const [referenceId, setReference] = useState(initialModelId ?? "");
  const [batch, setBatch] = useState<StudioBatch | null>(null);
  const [batchDone, setBatchDone] = useState<string[]>([]);
  const [history, setHistory] = useState<History>({ quotes: [], ...pricing, jobs: [] });
  const historyVersion = useRef(0);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const locked = useRef(false);
  const [error, setError] = useState("");
  const [reviewId, setReview] = useState("");
  const pending = useRef<{ signature: string; key: string } | null>(null);
  const form = useRef<HTMLFormElement>(null);
  const product = products.find((item) => item.id === productId);
  const script = spokenCopy ?? defaultFashionFilmScript(product?.name || "this piece");
  const intro = professional && filmDirection === "product-intro";
  const scriptError = professional ? fashionFilmInputError(filmDirection, intro ? script : undefined) : null;
  const filmLabel = professional ? fashionFilmPresets[filmDirection].label : "";
  const quote = findStudioQuote(history.quotes, modelKey, customAd ? adDuration : undefined);
  const needsModel = !video && (!!quote?.requiresModel || talent === "My reference model");
  const stills = product ? assets.filter(item => isCampaignPhoto(item, product, campaignId) && (!(professional || customAd) || item.kind !== "design")) : [];
  const editablePhoto = !video && !batch && supportsPhotoReference(modelKey);
  const sourceId = video
    ? source ? stills.find(s => s.id === source)?.id : stills[0]?.id
    : (editablePhoto && stills.find(item => item.id === source)?.id) || product?.asset_id;
  const sourcePhoto = stills.find(item => item.id === sourceId);
  const flatLay = professional && sourcePhoto?.metadata?.composition === "Flat lay";
  const photoStudio = workspaceHref("studio/photography", workspaceId, {
    setup: "on-model", ...(productId && { product: productId }), ...(campaignId && { campaign: campaignId }),
  });
  const models = assets.filter(
    (item) =>
      item.kind === "model" ||
      (item.kind === "image" &&
        item.approved &&
        item.metadata?.syntheticModel === true &&
        getProfile(item)),
  );
  const recommendedKey = professional || customAd ? undefined : video ? suggestedMotion.model
    : needsModel && referenceId && (modelKey === "tryon" || settings.style === "On-model") ? "garment-transfer"
    : !quote?.requiresModel && ["Product close-up", "Luxury editorial", "Website hero"].includes(settings.style) ? "editorial"
    : undefined;
  const recommended = history.quotes.find(item => item.enabled && item.key === recommendedKey && item.key !== modelKey && (!desk || !item.requiresModel));
  function chooseFormat(format: FilmFormat) {
    if (format === "minimax") setModel("video-minimax");
    else if (format === "clip") setModel("video-standard");
    else {
      setFilmDirection(format);
      setModel(format === "product-intro" ? "video-fashion-film-audio" : "video-fashion-film");
    }
  }
  function shotControl(label: string, field: keyof ShotSettings, options: readonly string[]) {
    return (
      <label>
        {label}
        <select name={field} value={settings[field]}
          onChange={e => setSettings(current => ({ ...current, [field]: e.target.value }))}>
          {options.map(option => <option key={option}>{option}</option>)}
        </select>
      </label>
    );
  }
  const batchChoices = batch
    ? products.filter(
        (item) =>
          batch.productIds.includes(item.id) && !batchDone.includes(item.id),
      )
    : products;
  const jobs = history.jobs.filter(item => !isAdvancedModel(item.modelKey) && item.video === video && (!campaignId || item.campaignId === campaignId));
  const review = jobs.find((item) => item.id === reviewId) ?? jobs[0];
  const reviewFormat = review?.modelKey === "video-minimax" && review.durationSeconds
    ? `MiniMax custom ad · ${review.durationSeconds}s`
    : review?.filmDirection ? fashionFilmPresets[review.filmDirection].label : review?.model;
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
    const version = ++historyVersion.current;
    const data = await request<History>(listUrl);
    if (version === historyVersion.current) setHistory(data);
  }
  useEffect(() => {
    let alive = true;
    if (!workspaceId) return;
    const version = ++historyVersion.current;
    request<History>(listUrl)
      .then((data) => {
        if (alive && version === historyVersion.current) setHistory(data);
      })
      .catch((e: Error) => {
        if (alive && version === historyVersion.current) setError(e.message);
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
  function resetConfirmations() {
    for (const box of form.current?.querySelectorAll<HTMLInputElement>('input[type="checkbox"]') ?? []) {
      box.checked = false;
    }
  }
  const updateJob = useCallback((job: PublicJob) => {
    historyVersion.current++;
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
    if (!quote?.enabled || locked.current || scriptError || flatLay || (customAd && !adPrompt.trim())) return;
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
      sourceAssetId: video || (editablePhoto && sourceId !== product?.asset_id) ? sourceId : undefined,
      endAssetId: modelKey === "video-pro" ? value("endAssetId") || undefined : undefined,
      modelAssetId: !video && needsModel ? value("modelAsset") : undefined,
      style: value("style") || undefined,
      background: value("background") || undefined,
      lighting: value("lighting") || undefined,
      composition: value("composition") || undefined,
      ratio: value("ratio") || undefined,
      motion: value("motion") || undefined,
      motionPrompt: quickClip ? value("motionPrompt") || undefined : undefined,
      adPrompt: customAd ? adPrompt.trim() : undefined,
      durationSeconds: customAd ? adDuration : undefined,
      filmDirection: professional ? filmDirection : undefined,
      filmScript: intro ? script.trim() : undefined,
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
      resetConfirmations();
      try {
        await reload();
      } catch {
        /* The submitted job remains visible if a balance refresh fails. */
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Generation unavailable.");
      if (customAd && e instanceof StudioRequestError && [400, 402, 409].includes(e.status)) {
        resetConfirmations();
        // Keep the pending request key for a retry with the same confirmed brief.
        try {
          await reload();
        } catch {
          // The original rejection remains visible. Refresh history also reloads the available quotes.
        }
      }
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
      if (!video && changed.approved && campaignId && outputCampaign === campaignId) {
        try {
          await saveWorkspace({ action: "selectCampaignPhoto", workspace: workspaceId, campaign: campaignId, asset: output });
        } catch {
          setError("Your photo was approved. Select it in the campaign workflow to use it as the campaign photo.");
        }
      }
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
          <h2>{video ? "Create a fashion video ad" : "New product photograph"}</h2>
          {desk && <section className={styles.campaignBrief} aria-label="Campaign brief">
            <h3>{deskFormatLabels[desk.format]}</h3>
            <dl>
              <dt>Campaign framing</dt><dd>{video && speakingDesk ? "Follows the approved photograph" : desk.ratio}</dd>
              {desk.hook && <><dt>Opening hook</dt><dd>{desk.hook}</dd></>}
              {desk.location && <><dt>Location</dt><dd>{desk.location}</dd></>}
              {desk.motion && video && <><dt>Motion</dt><dd>{desk.motion}</dd></>}
              {!video && desk.prompt && <><dt>Direction</dt><dd>{desk.prompt}</dd></>}
            </dl>
          </section>}
          {video && !videoDesk && <FilmFormatPicker value={customAd ? "minimax" : professional ? filmDirection : "clip"} onChange={chooseFormat} />}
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
          {!video && !quote?.requiresModel && (
            <fieldset className={styles.presets}>
              <legend>Shot setup</legend>
              <div className={styles.photoLooks}>
                {setups.map(setup => (
                  <button key={setup.name} type="button"
                    aria-pressed={Object.entries(setup.settings).every(([field, value]) =>
                      settings[field as keyof ShotSettings] === (desk && field === "ratio" ? desk.ratio : value)) &&
                      (setup.talent === talent || (setup.talent === "Synthetic adult model" && talent === "My reference model"))}
                    onClick={() => {
                      setSettings(desk ? { ...setup.settings, ratio: desk.ratio } : setup.settings);
                      setTalent(setup.talent === "Synthetic adult model" && talent === "My reference model" ? talent : setup.talent);
                    }}>
                    <Image src={setupExamples[setup.name]} alt="" width={180} height={128} sizes="(max-width: 700px) 35vw, 12vw" />
                    <span>{setup.name}</span>
                  </button>
                ))}
              </div>
            </fieldset>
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
                  setSpokenCopy(null);
                  setAdPrompt("");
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
            {editablePhoto && stills.some(item => item.id !== product?.asset_id) && <label>
              Starting photograph
              <select value={sourceId || ""} onChange={e => setSource(e.target.value)}>
                {product?.asset_id && <option value={product.asset_id}>Original product photo</option>}
                {stills.filter(item => item.id !== product?.asset_id).map(item =>
                  <option key={item.id} value={item.id}>{item.name}</option>)}
              </select>
            </label>}
            {(!video || quickClip) && <label>
              Generation model
              <select
                value={modelKey}
                onChange={(e) => setModel(e.target.value as ModelKey)}
              >
                {history.quotes
                  .filter(
                    (item) => item.mode === mode && item.key !== "concept" && item.key !== "video-minimax" && !isAdvancedModel(item.key) && !isFashionFilmModel(item.key) && (!desk || !item.requiresModel),
                  )
                  .map((item) => (
                    <option key={item.key} value={item.key}>
                      {item.label}
                      {item.minimumPlan === "pro" ? " · Pro / Max" : ""}
                    </option>
                  ))}
              </select>
            </label>}
            {video ? (
              <>
                <label>
                  Approved starting image
                  <select
                    value={sourceId || ""}
                    onChange={(e) => setSource(e.target.value)}
                    required
                  >
                    {!sourceId && (
                      <option value="">{stills.length ? "Select an approved photo" : "Approve a product image first"}</option>
                    )}
                    {stills.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.name}
                      </option>
                    ))}
                  </select>
                </label>
                {modelKey === "video-pro" && <label>Approved ending image
                  <select name="endAssetId" key={sourceId} defaultValue="">
                    <option value="">Let the motion determine the final frame</option>
                    {stills.filter(item => item.id !== sourceId).map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
                  </select>
                </label>}
                {quickClip && <><label>Camera movement
                  <select name="motion" value={motionName} onChange={event => setMotionName(event.target.value)}>
                    {motions.map(name => <option key={name}>{name}</option>)}
                  </select>
                </label>
                <div className={styles.motionReference}>
                  <Image src={motion.thumbnail} alt="" width={72} height={88} />
                  <p><strong>Framing reference</strong><br />{motion.framing} · {suggestedMotion.ratio}<br />
                    {history.quotes.find(item => item.key === suggestedMotion.model)?.label ?? "Image to video"} · 5 seconds</p>
                </div>
                <label>Motion direction
                  <textarea key={motion.name} name="motionPrompt" defaultValue={motion.prompt} rows={4} maxLength={400} required />
                </label></>}
              </>
            ) : (
              <>
                {!quote?.requiresModel && (
                  <>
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
                    {shotControl("Aspect ratio", "ratio", ratios)}
                    <details className={styles.artDirection}>
                      <summary>Adjust art direction</summary>
                      <div className={styles.fields}>
                        {shotControl("Photography style", "style", photoStyles)}
                        {!desk?.location && shotControl("Background", "background", backdrops)}
                        {shotControl("Lighting", "lighting", lights)}
                        {shotControl("Composition", "composition", compositions)}
                      </div>
                    </details>
                  </>
                )}
                {needsModel && (
                  <label>
                    Authorized model reference
                    <select
                      name="modelAsset"
                      required
                      value={referenceId}
                      onChange={(e) => {
                        setReference(e.target.value);
                        const profile = getProfile(models.find(item => item.id === e.target.value));
                        if (profile) setSettings(desk ? { ...profile, ratio: desk.ratio } : profile);
                      }}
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
          {miniMaxPlan && <MiniMaxBrief prompt={adPrompt} setPrompt={setAdPrompt} seconds={adDuration} setSeconds={setAdDuration}
            shots={miniMaxPlan.shotSeconds.length} />}
          {customAd && videoDesk && <p className={styles.hint}>
            The starting photo fits inside a {videoDesk.ratio} frame. Neutral margins preserve the whole garment when the photo has a different shape.
          </p>}
          {professional && <>
            <div className={styles.sourceAdvice}>
              {sourceId && <Image unoptimized src={refUrl(sourceId)} width={68} height={84} alt="Selected starting photo" />}
              <div>
                <strong>{intro ? "Start with a visible face" : "Start with a full-length model photo"}</strong>
                <p>{flatLay ? "This photo is a flat lay. " : ""}{intro ? "Use a front-facing model wearing the garment, with their mouth clearly visible." : "Choose an approved photo of a model wearing this garment, with room around their feet."}</p>
                <Link href={photoStudio}>Create an on-model photo</Link>
              </div>
            </div>
            <FilmStoryboard direction={filmDirection} script={script} onScript={setSpokenCopy} error={scriptError} />
          </>}
          {quickClip && (
            <p className={styles.hint}>
              The film follows the starting image’s framing. Use a vertical
              image for 9:16.
            </p>
          )}
          {recommended && (
            <button className={styles.choice} type="button" onClick={() => setModel(recommended.key)}>
              Use {recommended.label} · ${recommended.estimatedUsd}
            </button>
          )}
          <div className={styles.cost} aria-live="polite">
            {quote ? (
              <>
                <strong>
                  {history.complimentary ? "Complimentary admin test" :
                    `${quote.credits ?? "—"} generation ${quote.credits === 1 ? "credit" : "credits"}`}
                </strong>
                <span>
                  {miniMaxPlan ? `MiniMax H3 Max · ${adDuration}-second custom ad` : professional ? `${filmLabel} · ${quote.label} · ${intro ? "Generated speech" : "Silent"}` : `1 ${video ? "five-second film" : "image"}`} · Estimated provider cost{" "}
                  {formatGenerationCost.format(miniMaxPlan ? miniMaxPlan.expectedMicros / 1e6 : quote.estimatedUsd)}
                </span>
                {miniMaxPlan && <small>Maximum provider reservation {formatGenerationCost.format(quote.estimatedUsd)}, including the final edit and a duration allowance for each take.</small>}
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
            <div className={styles.checks} key={customAd ? JSON.stringify([productId, sourceId, modelKey, adDuration, adPrompt]) : professional ? [modelKey, filmDirection, sourceId].join("/") : modelKey}>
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
                  {customAd ? `Generate one ${adDuration}-second ad and reserve up to ${formatGenerationCost.format(quote.estimatedUsd)} in provider spend.` : professional
                    ? `Generate one ${fashionFilmDuration}-second ad. I confirm the photo shows a model wearing the garment${intro ? " with a clearly visible face" : ""}.`
                    : "Generate one five-second video from this approved still."}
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
              !!scriptError || flatLay || (customAd && !adPrompt.trim()) ||
              !sourceId ||
              (!video && needsModel && !models.length)
            }
          >
            {busy
              ? "Working…"
              : video
                ? customAd ? `Generate ${adDuration}-second custom ad` : professional ? "Generate 15-second ad" : "Generate film"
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
            {review.title} · {reviewFormat} · {statusText[review.state]}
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
        {review?.filmDirection === "product-intro" && review.script && <p className={styles.hint}>
          <strong>Presenter’s line</strong><br /><span>{review.script}</span>
        </p>}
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
              {!video && <PhotoCampaignActions workspace={workspaceId} photo={output} campaign={outputCampaign}
                format={outputCampaign === campaignId ? desk?.format : undefined} />}
              {outputCampaign && (
                <Link href={workspaceHref("campaigns", workspaceId, { campaign: outputCampaign })}>
                  Open campaign package
                </Link>
              )}
              </>
            ) : (
              <>
                <p>{review?.modelKey === "video-minimax"
                  ? "Play the full ad with sound. Check the garment details, movement and final frame against your brief before approval."
                  : review?.modelKey === "video-fashion-film-audio"
                  ? "Play with sound and check the spoken line, lip movement and garment details before approval."
                  : review?.modelKey === "video-fashion-film"
                    ? "Watch the walk, poses and fabric movement. Compare the garment in each shot with the source photo."
                    : "Check the color, pattern, logo and garment details against your source."}</p>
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
                    : !video && campaignId ? "Approve and use as campaign photo" : "Approve for publication"}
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
                      {statusText[job.state]} · {job.filmDirection ? fashionFilmPresets[job.filmDirection].label : job.model}
                      {job.modelKey === "video-minimax" && job.durationSeconds ? ` · ${job.durationSeconds}s` : ""}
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
