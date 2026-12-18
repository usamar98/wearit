"use client";
import { useLocale } from "@/components/Locale";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";
import {
  ArrowUpRight,
  Check,
  ChevronsLeftRight,
  Clapperboard,
  Mic,
  Download,
  LoaderCircle,
  RotateCw,
  SlidersHorizontal,
  Sparkles,
  X,
} from "lucide-react";
import {
  useAdvancedStudioJobs,
  studioRequest,
} from "@/components/brands/useAdvancedStudioJobs";
import {
  studioHref,
  isUgcModel,
  type StudioModel,
  type UgcModel,
  type StudioProject,
  type StudioSession,
} from "@/lib/brands/fashion-studio";
import { assetUrl } from "@/lib/brands/content";
import { saveWorkspace } from "@/lib/brands/merchant-journey";
import {
  findStudioQuote,
  ratios,
  type PublicJob,
  type GenerationInput,
} from "@/lib/brands/fal-contract";
import {
  engineNames,
  photoEngines,
  timedVideo,
  cameraKeys,
  cameraLabels,
  cameraMoves,
} from "@/lib/brands/studio-engines";
import { getMotionPreset } from "@/lib/brands/motion-presets";
import { motions, photos } from "./presets";
import { StyleSelect, accept, upload } from "./StyleSelect";
import s from "./studio.module.css";

type Props = {
  session: StudioSession;
  mode: "photo" | "video";
  project: StudioProject;
  product: { id: string; name: string; asset_id: string };
  preset: string;
  source: string;
  chooseFrame: (frame: string) => void;
};
type ShootModel = Exclude<
  StudioModel,
  UgcModel | "video-draft" | "video-finish" | "video-motion" | "motion-transfer"
>;
const active = (job: PublicJob) =>
  ["queued", "processing", "requires_reconciliation"].includes(job.state);
const usd = (locale: string) =>
  new Intl.NumberFormat(locale, {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 3,
  });
const grade = {
  ...photoEngines,
  "video-kling45": engineNames["video-kling45"],
  "video-muse": engineNames["video-muse"],
  "video-standard": "Standard",
  "video-pro": "Pro",
  "video-cinema": "Cinema",
  "video-minimax": "MiniMax",
};
const lengths = [5, 10, 15, 20, 25, 30, 35, 40, 45];

function Compare({ src }: { src: string }) {
  const { t } = useLocale();
  const [percent, move] = useState(50);
  return (
    <div className={s.compare}>
      <Image
        src={src}
        alt={t("Original product for comparison")}
        fill
        unoptimized
        style={{ clipPath: "inset(0 " + (100 - percent) + "% 0 0)" }}
      />
      <div style={{ left: percent + "%" }}>
        <ChevronsLeftRight size={20} />
      </div>
      <input
        type="range"
        aria-label={t("Reveal original photo")}
        min={0}
        max={100}
        value={percent}
        onChange={(e) => move(Number(e.target.value))}
      />
    </div>
  );
}

export function Shoot({
  session,
  mode,
  project,
  product,
  preset,
  source,
  chooseFrame,
}: Props) {
  const { t, locale } = useLocale();
  const { workspace, canEdit } = session;
  const router = useRouter();
  const video = mode === "video";
  const studio = useAdvancedStudioJobs(workspace, "studio", project.id);
  const { history, busy, loading, error } = studio;
  const jobs = history.jobs.filter(
    (j) => j.productId === product.id && j.campaignId === project.id,
  );
  const shots = jobs.filter(
    (j) => !j.video && j.state === "completed" && j.approved && j.assetId,
  );
  const [chosen, setChosen] = useState(source);
  const frames = Array.from(
    new Set([
      ...shots.map((j) => j.assetId!),
      ...(project.cover ? [project.cover] : []),
      product.asset_id,
    ]),
  );
  const lastFrame = jobs.find(
    (j) =>
      j.video &&
      !isUgcModel(j.modelKey) &&
      j.sourceId &&
      frames.includes(j.sourceId),
  )?.sourceId;
  const frame =
    video && frames.includes(chosen)
      ? chosen
      : video
        ? lastFrame || frames[0]
        : product.asset_id;
  const [style, pickStyle] = useState(preset);
  const photo = photos.find((p) => p.id === style) || photos[0];
  const motion =
    motions.find((p) => p.id === style) ||
    motions.find((p) => p.id === "push")!;
  const [ratio, setRatio] = useState<GenerationInput["ratio"]>(
    photo.id === "creator" ? "9:16" : "4:5",
  );
  const [seconds, setSeconds] = useState(5);
  const [model, setModel] = useState<ShootModel>(
    video ? "video-muse" : "banana-3",
  );
  const [camera, move] = useState<keyof typeof cameraMoves>("auto");
  const [direction, direct] = useState("");
  const [reference, setReference] = useState<File>();
  const [rights, setRights] = useState(false);
  const [preparing, prepare] = useState(false);
  const [alert, setAlert] = useState("");
  const [compare, setCompare] = useState(false);
  const preview = useRef<HTMLElement>(null);
  const [focus, select] = useState<string | null>(null);
  const lock = useRef(false);
  const modelSource = useRef<{ file: File; id: string } | null>(null);
  const mini = model === "video-minimax";
  const quote = findStudioQuote(history.quotes, model, seconds);
  const pending = jobs.find(active);
  const locked = loading || busy || preparing;
  const disabled = locked || !canEdit || !!pending;
  const results = jobs.filter(
    (j) =>
      !isUgcModel(j.modelKey) &&
      j.video === video &&
      (!video || j.sourceId === frame),
  );
  const current =
    focus === null ? results[0] : results.find((j) => j.id === focus);
  const result = current?.state === "completed" ? current.assetId : null;
  const url = (asset: string) => assetUrl(workspace, asset);
  const thumb = result || frame;
  const available = history.quotes.filter(
    (q) =>
      Object.hasOwn(grade, q.key) &&
      q.mode === (video ? "video" : "photography") &&
      (!q.durationSeconds || q.durationSeconds === seconds),
  );
  const quotedPrice =
    quote?.credits == null ? null : history.complimentary ? 0 : quote.credits;

  async function generate(event: FormEvent) {
    event.preventDefault();
    if (
      disabled ||
      lock.current ||
      !rights ||
      !quote?.enabled ||
      !quote.credits
    )
      return;
    lock.current = true;
    prepare(true);
    setAlert("");
    try {
      const withModel = !video && photo.talent !== "Garment only" && reference;
      if (withModel && modelSource.current?.file !== withModel) {
        const asset = await upload(
          workspace,
          withModel,
          "Model reference",
          "model",
        );
        modelSource.current = { file: withModel, id: asset.id };
      }
      const prompt =
        (!video && photo.id === "creator"
          ? "Candid creator try-on. Adult wearing the garment, facing the lens with eyes and mouth fully visible. Natural expression, relaxed hands, clean background, no phone or text. "
          : "") + direction.trim();
      const motionText = (
        (camera === "auto" ? "" : "Camera: " + cameraMoves[camera] + ". ") +
        getMotionPreset(motion.motion).prompt +
        (prompt ? " " + prompt : "")
      ).slice(0, 400);
      const paid = await studio.submit({
        workspaceId: workspace,
        campaignId: project.id,
        productId: product.id,
        model,
        rightsConfirmed: true,
        confirmCredits: quote.credits,
        confirmUsd: quote.estimatedUsd,
        confirmPremium: quote.premium,
        confirmVideo: video,
        ...(video
          ? {
              sourceAssetId: frame,
              motion: motion.motion,
              ...(timedVideo(model) && { durationSeconds: seconds }),
              ...(mini
                ? { durationSeconds: seconds, adPrompt: motionText }
                : prompt || camera !== "auto"
                  ? { motionPrompt: motionText }
                  : {}),
            }
          : {
              style: photo.style,
              composition: photo.composition,
              lighting: photo.lighting,
              background: photo.background,
              ratio,
              talent: withModel ? "My reference model" : photo.talent,
              ...(withModel && { modelAssetId: modelSource.current?.id }),
              ...(prompt && { photoPrompt: prompt.slice(0, 400) }),
            }),
      });
      if (paid) {
        select(null);
        setRights(false);
        setCompare(false);
        if (window.matchMedia("(max-width:760px)").matches)
          preview.current?.scrollIntoView({
            behavior: "instant",
            block: "start",
          });
      }
    } catch (e) {
      setAlert(e instanceof Error ? e.message : "Could not start generation.");
    } finally {
      lock.current = false;
      prepare(false);
    }
  }
  async function approve() {
    if (!current || !result || locked || !canEdit) return;
    await studio.action(async () => {
      await studioRequest(url(result), {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "approve" }),
      });
      if (!video)
        await saveWorkspace({
          action: "selectCampaignPhoto",
          workspace,
          campaign: project.id,
          asset: result,
        });
      if (!video) chooseFrame(result);
      await studio.reloadHistory();
      router.refresh();
    });
  }
  function selectFrame(id: string) {
    setChosen(id);
    chooseFrame(id);
    select(null);
    setRights(false);
  }
  const review = current?.review?.status === "open";
  return (
    <div className={s.stage}>
      <section
        className={s.preview}
        ref={preview}
        aria-label={t("Project preview")}
      >
        <div className={s.media}>
          {result && video ? (
            <video
              key={result}
              src={url(result)}
              controls
              playsInline
              preload="metadata"
              aria-label={t("Generated video")}
            />
          ) : (
            <Image
              key={thumb}
              src={url(thumb)}
              alt={
                result
                  ? t("Generated photo")
                  : video
                    ? t("Starting frame")
                    : t("Original product")
              }
              unoptimized
              width={900}
              height={1150}
            />
          )}
          {!video && result && compare && (
            <Compare src={url(product.asset_id)} />
          )}
          <span className={s.tag}>
            {result
              ? compare
                ? t("Original")
                : current?.approved
                  ? t("Approved")
                  : t("For review")
              : video
                ? t("First frame")
                : t("Original")}
          </span>
          {!video && result && (
            <button
              className={s.compareButton}
              type="button"
              aria-pressed={compare}
              onClick={() => setCompare(!compare)}
            >
              <ChevronsLeftRight size={15} />
              {compare ? t("Show result") : t("Compare")}
            </button>
          )}
          {pending && (
            <div role="status" className={s.pending}>
              <LoaderCircle className={s.spin} size={20} />
              <span>
                {pending.statusDetail ||
                  (pending.state === "requires_reconciliation"
                    ? t("Checking the provider response. Your job is saved.")
                    : "Creating your " +
                      (pending.video ? "video" : "photo") +
                      ". You can return to this project later.")}
              </span>
              <button
                type="button"
                disabled={locked}
                onClick={() => void studio.refresh(pending.id)}
              >
                <RotateCw size={14} />
                {t("Check status")}
              </button>
            </div>
          )}
        </div>
        {result && current && (
          <div className={s.review}>
            {!current.approved ? (
              <>
                {review ? (
                  <p role="status">
                    {t(
                      "This result has a reported garment issue. Choose another take or generate a replacement.",
                    )}
                  </p>
                ) : (
                  <p>
                    {t("Check the color, texture and fit before approving.")}
                  </p>
                )}
                {canEdit && !review && (
                  <button
                    type="button"
                    disabled={locked}
                    className={s.dark}
                    onClick={approve}
                  >
                    <Check size={17} />
                    {t(video ? "Approve video" : "Approve photo")}
                  </button>
                )}
              </>
            ) : (
              <>
                <a
                  download
                  className={s.outline}
                  href={url(result) + "&download=1"}
                >
                  <Download size={16} />
                  {t(video ? "Download video" : "Download photo")}
                </a>
                {!video && (
                  <Link
                    className={s.dark}
                    href={studioHref(
                      "video",
                      workspace,
                      project.id,
                      "",
                      result,
                    )}
                  >
                    <Clapperboard size={16} />
                    {t("Animate photo")} <ArrowUpRight size={15} />
                  </Link>
                )}
                {(video || current.onModelLook) && (
                  <Link
                    className={s.outline}
                    href={studioHref(
                      "ugc",
                      workspace,
                      project.id,
                      "",
                      video ? frame : result,
                    )}
                  >
                    <Mic size={16} />
                    {t("Make UGC ad")}
                  </Link>
                )}
              </>
            )}
          </div>
        )}
        {results.some((j) => j.assetId) && (
          <div className={s.history} role="group" aria-label={t("Saved takes")}>
            <button
              type="button"
              onClick={() => {
                select("");
                setCompare(false);
              }}
              aria-pressed={!result}
            >
              {video ? t("First frame") : t("Original")}
            </button>
            {results
              .filter((j) => j.assetId)
              .map((j, i, all) => (
                <button
                  key={j.id}
                  type="button"
                  aria-pressed={j.id === current?.id}
                  onClick={() => {
                    select(j.id);
                    if (!video && j.approved && j.assetId)
                      chooseFrame(j.assetId);
                  }}
                >
                  {video ? t("Video") : t("Photo")} {all.length - i}
                  {j.approved && <Check size={13} />}
                </button>
              ))}
          </div>
        )}
        {current?.state === "failed" && (
          <p role="status">
            {current.statusDetail ||
              t("The last generation failed. You can try again.")}
          </p>
        )}
        {(alert || error) && (
          <p className={s.error} role="alert">
            {alert || error}{" "}
            <button
              type="button"
              disabled={locked}
              onClick={() => {
                setAlert("");
                void studio.refresh();
              }}
            >
              {t("Refresh details")}
            </button>
          </p>
        )}
      </section>
      <form className={s.form} onSubmit={generate}>
        <h2>{video ? t("Direct your video") : t("Set up your shoot")}</h2>
        {video && (
          <div className={s.frames}>
            <b>{t("Starting frame")}</b>
            <div>
              {frames.map((id, i) => (
                <button
                  type="button"
                  key={id}
                  aria-pressed={frame === id}
                  aria-label={
                    id === product.asset_id
                      ? t("Original product")
                      : "Approved photo " + (frames.length - i - 1)
                  }
                  onClick={() => selectFrame(id)}
                  disabled={locked}
                >
                  <Image src={url(id)} alt="" unoptimized fill />
                </button>
              ))}
            </div>
            {frame === product.asset_id && (
              <p>
                {t(
                  "For a walking shot, start with a full-length photo of a model.",
                )}{" "}
                <Link href={studioHref("photo", workspace, project.id)}>
                  {t("Create one")}
                </Link>
              </p>
            )}
          </div>
        )}
        <StyleSelect
          mode={mode}
          selected={video ? motion.id : photo.id}
          disabled={disabled}
          onChange={(id) => {
            pickStyle(id);
            if (id === "creator") setRatio("9:16");
          }}
        />
        <p className={s.hint}>
          {video
            ? "Best with " +
              getMotionPreset(motion.motion).framing.toLowerCase() +
              "."
            : photo.composition +
              " · " +
              photo.lighting +
              " · " +
              photo.background}
        </p>
        <div className={s.pair}>
          {!video ? (
            <label className={s.field}>
              {t("Aspect ratio")}
              <select
                value={ratio}
                onChange={(e) => setRatio(e.target.value as typeof ratio)}
                disabled={disabled}
              >
                {ratios.map((r) => (
                  <option key={r}>{r}</option>
                ))}
              </select>
            </label>
          ) : (
            <label className={s.field}>
              {t("Duration")}
              <select
                value={seconds}
                disabled={disabled}
                onChange={(e) => {
                  const n = Number(e.target.value);
                  setSeconds(n);
                  if (n > 30) setModel("video-kling45");
                  else if (n > 5 && !timedVideo(model))
                    setModel("video-minimax");
                  setRights(false);
                }}
              >
                {lengths.map((n) => (
                  <option value={n} key={n}>
                    {n} {t("seconds")}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label className={s.field}>
            {t("Quality")}
            <select
              value={model}
              disabled={disabled}
              onChange={(e) => {
                setModel(e.target.value as ShootModel);
                setRights(false);
              }}
            >
              {available
                .filter(
                  (q) =>
                    !video ||
                    seconds === 5 ||
                    q.key === "video-minimax" ||
                    timedVideo(q.key),
                )
                .map((q) => (
                  <option key={q.key} value={q.key}>
                    {grade[q.key as ShootModel]}
                  </option>
                ))}
            </select>
          </label>
        </div>
        {video && (
          <label className={s.field}>
            {t("Camera movement")}
            <select
              disabled={disabled}
              value={camera}
              onChange={(e) => {
                move(e.target.value as keyof typeof cameraMoves);
                setRights(false);
              }}
            >
              {cameraKeys.map((id) => (
                <option key={id} value={id}>
                  {t(cameraLabels[id])}
                </option>
              ))}
            </select>
            <span>{t(cameraMoves[camera])}</span>
          </label>
        )}
        <details className={s.direction}>
          <summary>
            <SlidersHorizontal size={15} />
            {t("Creative direction")} <span>{t("Optional")}</span>
          </summary>
          <label className={s.field}>
            {video ? t("Motion notes") : t("Photographer’s notes")}
            <textarea
              rows={3}
              maxLength={video ? 180 : 400}
              value={direction}
              disabled={disabled}
              onChange={(e) => direct(e.target.value)}
              placeholder={
                video
                  ? t("Keep the model centered as she turns…")
                  : t("Relaxed pose, soft shadows, arms at the sides…")
              }
            />
          </label>
          {!video && photo.talent !== "Garment only" && (
            <div className={s.fileRow}>
              <label className={s.field}>
                {t("Adult model reference")}
                <input
                  type="file"
                  accept={accept}
                  disabled={disabled}
                  onChange={(e) => setReference(e.target.files?.[0])}
                />
                <span>
                  {reference?.name ||
                    t("Without a reference, we’ll create an AI model.")}
                </span>
              </label>
              {reference && (
                <button
                  type="button"
                  aria-label={t("Remove model")}
                  disabled={disabled}
                  onClick={(e) => {
                    const input =
                      e.currentTarget.parentElement?.querySelector("input");
                    if (input) input.value = "";
                    setReference(undefined);
                  }}
                >
                  <X size={16} />
                </button>
              )}
            </div>
          )}
        </details>
        {loading ? (
          <p role="status">{t("Loading your saved work and pricing…")}</p>
        ) : quote ? (
          <>
            <div className={s.quote} aria-live="polite">
              <div>
                <b>{video ? "MP4 · " + seconds + "s" : "JPEG · " + ratio}</b>
                {quotedPrice !== null && (
                  <strong>
                    {quotedPrice}{" "}
                    {quotedPrice === 1 ? t("credit") : t("credits")}
                  </strong>
                )}
              </div>
              <span>{quote.label}</span>
              <span>
                {t("Estimated provider cost")}{" "}
                {usd(locale).format(quote.estimatedUsd)}
                {history.complimentary
                  ? " " + t("· Complimentary access")
                  : history.generationCredits != null
                    ? " · " +
                      t("{count} credits left", {
                        count: history.generationCredits,
                      })
                    : ""}
              </span>
              {mini && seconds > 15 && (
                <span>{t("Two generated shots combined in one video.")}</span>
              )}
            </div>
            {!quote.enabled ? (
              <div className={s.notice} role="status">
                {quote.reason && t(quote.reason)}{" "}
                {quote.billingRequired ? (
                  <Link href={"/brands/billing?workspace=" + workspace}>
                    {t("View billing")}
                  </Link>
                ) : (
                  <button
                    type="button"
                    disabled={locked}
                    onClick={() => void studio.refresh()}
                  >
                    {t("Check again")}
                  </button>
                )}
              </div>
            ) : (
              <>
                <label className={s.permission}>
                  <input
                    type="checkbox"
                    checked={rights}
                    disabled={disabled}
                    onChange={(e) => setRights(e.target.checked)}
                  />
                  {t(
                    "I have permission to send these images for generation and approve the cost above.",
                  )}
                </label>
                <button
                  className={s.primary}
                  type="submit"
                  disabled={disabled || !rights}
                >
                  <Sparkles size={16} />
                  {preparing
                    ? t("Starting…")
                    : pending
                      ? t("In progress")
                      : t(video ? "Generate video" : "Generate photo")}
                </button>
              </>
            )}
          </>
        ) : (
          <p role="status">
            {t("Pricing is unavailable.")}{" "}
            <button type="button" onClick={() => void studio.refresh()}>
              {t("Retry")}
            </button>
          </p>
        )}
      </form>
    </div>
  );
}
