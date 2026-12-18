"use client";
import { useLocale } from "@/components/Locale";

import Image from "next/image";
import Link from "next/link";
import { useRef, useState, type FormEvent } from "react";
import {
  ArrowUpRight,
  Camera,
  Captions,
  Check,
  Clapperboard,
  Download,
  LoaderCircle,
  Mic,
  Plus,
  RotateCw,
  Sparkles,
  UserRound,
} from "lucide-react";
import { useAdvancedStudioJobs } from "@/components/brands/useAdvancedStudioJobs";
import { assetUrl } from "@/lib/brands/content";
import {
  isUgcModel,
  studioHref,
  ugcModels,
  type UgcModel,
  type StudioProject,
  type StudioSession,
} from "@/lib/brands/fashion-studio";
import {
  defaultFashionFilmScript,
  fashionFilmScriptMaxLength,
  fashionFilmScriptMaxWords,
} from "@/lib/brands/fashion-film";
import { findStudioQuote, type PublicJob } from "@/lib/brands/fal-contract";
import { SpokenPreview } from "./SpokenPreview";
import { campaignPackage } from "./ad-media";
import s from "./studio.module.css";

type Props = {
  session: StudioSession;
  mode: "campaign" | "ugc";
  project: StudioProject;
  product: { id: string; name: string; asset_id: string };
  source: string;
  chooseFrame: (id: string) => void;
};
type Studio = ReturnType<typeof useAdvancedStudioJobs>;
const formats = {
  "ugc-muse": {
    label: "Creator dialogue",
    icon: UserRound,
    timing: "10s · 720p",
    copy: "Muse Video 2 · Speak directly to camera.",
    limit: 24,
    chars: 200,
  },
  "ugc-voice": {
    label: "Studio voiceover",
    icon: Mic,
    timing: "Up to 10s · 720p",
    copy: "Eleven v4 · Narration over a silent try-on.",
    limit: 18,
    chars: 200,
  },
  "talking-ad": {
    label: "Creator try-on",
    icon: UserRound,
    timing: "10s · 9:16",
    copy: "Talk to camera and show the fit.",
    limit: 24,
    chars: 200,
  },
  "video-fashion-film-audio": {
    label: "Spoken intro",
    icon: Mic,
    timing: "15s · Source framing",
    copy: "Introduce it, then show detail and fit.",
    limit: fashionFilmScriptMaxWords,
    chars: fashionFilmScriptMaxLength,
  },
};

function starterLine(name: string, model: UgcModel) {
  if (model === "ugc-voice")
    return "See the fit in motion. Watch the fabric move with every step and turn.";
  if (model === "video-fashion-film-audio") {
    const line = defaultFashionFilmScript(name);
    return (
      line[0].toUpperCase() +
      line.slice(1).replace(". watch", ". Watch").replace(" i turn", " I turn")
    );
  }
  const line =
    "Want to see how this looks on? Here’s " +
    name.trim() +
    ". Watch how it moves when I turn.";
  return line.length <= 200 && line.split(/\s+/).length <= 24
    ? line
    : "Want to see this on? Take a closer look at the details, then watch how it moves when I turn.";
}

function AdForm({
  studio,
  project,
  product,
  session,
  model,
  change,
  frame,
  pending,
  take,
  started,
}: Pick<Props, "project" | "product" | "session"> & {
  studio: Studio;
  model: UgcModel;
  change: (model: UgcModel) => void;
  frame: string;
  pending: boolean;
  take?: PublicJob;
  started: () => void;
}) {
  const { t, locale } = useLocale();
  const { history, busy, loading } = studio;
  const { workspace, canEdit } = session;
  const [script, write] = useState(
    take?.script || starterLine(product.name, model),
  );
  const [consent, confirm] = useState(false);
  const words = script.trim().split(/\s+/u).filter(Boolean).length;
  const format = formats[model];
  const intro = model === "video-fashion-film-audio";
  const quote = findStudioQuote(history.quotes, model);
  const valid =
    words <= format.limit &&
    script.length <= format.chars &&
    /[\p{L}\p{N}]/u.test(script);
  const blocked = busy || loading || pending || !canEdit;
  async function generate(event: FormEvent) {
    event.preventDefault();
    if (
      blocked ||
      !consent ||
      !valid ||
      !frame ||
      !quote?.enabled ||
      !quote.credits
    )
      return;
    const line = script.trim().replace(/\s+/gu, " ");
    const ok = await studio.submit({
      workspaceId: workspace,
      campaignId: project.id,
      productId: product.id,
      sourceAssetId: frame,
      model,
      rightsConfirmed: true,
      creatorConsent: true,
      confirmUsd: quote.estimatedUsd,
      confirmCredits: quote.credits,
      confirmPremium: quote.premium,
      confirmVideo: true,
      ...(intro
        ? { filmDirection: "product-intro", filmScript: line }
        : { script: line, ratio: "9:16" }),
    });
    if (ok) {
      confirm(false);
      started();
    }
  }
  return (
    <form className={s.form} onSubmit={generate}>
      <h2>{t("Direct your ad")}</h2>
      <p>
        {t(
          "Use the creator and garment in your photo. Choose how they introduce the look.",
        )}
      </p>
      <div role="group" aria-label={t("Ad format")} className={s.formatGrid}>
        {ugcModels.map((key) => {
          const option = formats[key];
          const Icon = option.icon;
          return (
            <button
              key={key}
              type="button"
              aria-pressed={model === key}
              disabled={busy}
              onClick={() => change(key)}
            >
              <span>
                <Icon size={17} />
                {key === model && <Check size={15} />}
              </span>
              <b>{t(option.label)}</b>
              <small>{t(option.timing)}</small>
              <span>{t(option.copy)}</span>
            </button>
          );
        })}
      </div>
      <label className={s.field}>
        <span className={s.scriptLabel}>
          <b>{t("Spoken script")}</b> {words} / {format.limit} {t("words")}
        </span>
        <textarea
          aria-label={t("Spoken script")}
          value={script}
          disabled={blocked}
          maxLength={format.chars}
          required
          aria-invalid={!valid}
          onChange={(event) => {
            write(event.target.value);
            confirm(false);
          }}
        />
        <span>
          {!valid
            ? t("Enter a spoken line within the word limit.")
            : model === "ugc-voice"
              ? t(
                  "Rachel narrates off camera. The clip ends with the narration or at 10 seconds.",
                )
              : intro
                ? t(
                    "The creator speaks for the first 7 seconds. Use a short English line.",
                  )
                : t(
                    "Write in the creator’s voice. Use only accurate product details.",
                  )}
        </span>
      </label>
      <div className={s.captionHint}>
        <Captions size={18} />
        {model.startsWith("ugc-")
          ? t("Scribe v2 subtitles")
          : t("Automatic subtitles")}{" "}
        {t("· Editable after rendering")}
      </div>
      {quote ? (
        <>
          <div className={s.quote} aria-live="polite">
            <div>
              <b>
                {t("MP4 ·")} {t(format.timing)}
              </b>
              {quote.credits != null && (
                <strong>
                  {history.complimentary ? 0 : quote.credits} {t("credits")}
                </strong>
              )}
            </div>
            <span>{quote.label}</span>
            <span>
              {t("Estimated provider cost")}{" "}
              {new Intl.NumberFormat(locale, {
                style: "currency",
                currency: "USD",
                maximumFractionDigits: 3,
              }).format(quote.estimatedUsd)}
              {history.complimentary
                ? " " + t("· Complimentary access")
                : history.generationCredits != null
                  ? " · " +
                    t("{count} credits left", {
                      count: history.generationCredits,
                    })
                  : ""}
            </span>
          </div>
          {!canEdit ? (
            <p>{t("Only workspace editors can generate ads.")}</p>
          ) : !quote.enabled ? (
            <div className={s.notice} role="status">
              {quote.reason && t(quote.reason)}{" "}
              {quote.billingRequired ? (
                <Link href={"/brands/billing?workspace=" + workspace}>
                  {t("View billing")}
                </Link>
              ) : (
                <button
                  type="button"
                  onClick={() => void studio.refresh()}
                  disabled={busy}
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
                  checked={consent}
                  disabled={blocked}
                  onChange={(event) => confirm(event.target.checked)}
                />
                {model === "ugc-voice"
                  ? t(
                      "I have permission to show this adult creator with AI narration.",
                    )
                  : t(
                      "I have permission to show this adult creator wearing the product and speaking these words with AI.",
                    )}{" "}
                {t("I approve the cost above.")}
              </label>
              <button
                type="submit"
                className={s.primary}
                disabled={blocked || !valid || !consent || !quote.credits}
              >
                <Sparkles size={16} />
                {pending
                  ? t("In progress")
                  : busy
                    ? t("Please wait…")
                    : take?.assetId
                      ? t("Generate another ad")
                      : t("Generate ad")}
              </button>
            </>
          )}
        </>
      ) : (
        <p role="status">
          {t("Pricing is unavailable.")}{" "}
          <button type="button" onClick={() => void studio.refresh()}>
            {t("Refresh pricing")}
          </button>
        </p>
      )}
    </form>
  );
}

function CampaignSteps({
  studio,
  project,
  session,
  frame,
  jobs,
}: Pick<Props, "session" | "project"> & {
  studio: Studio;
  frame: string;
  jobs: PublicJob[];
}) {
  const { t } = useLocale();
  const { workspace } = session;
  const approved = jobs.filter(
    (j) => j.approved && j.assetId && j.state === "completed",
  );
  const steps = [
    {
      mode: "photo",
      icon: Camera,
      title: "AI Photography",
      detail: "Create and approve a look.",
    },
    {
      mode: "video",
      icon: Clapperboard,
      title: "AI Video",
      detail: "Choose the model, location and motion.",
    },
    {
      mode: "ugc",
      icon: Mic,
      title: "UGC Ads",
      detail: "Add a voice and automatic subtitles.",
    },
  ] as const;
  return (
    <section className={s.form} aria-label={t("Campaign workspace")}>
      <h2>{t("Your campaign")}</h2>
      <p>
        {t(
          "Use the same product across all three studios. Each step is optional and priced separately.",
        )}
      </p>
      <div className={s.campaignSteps}>
        {steps.map(({ mode, icon: Icon, title, detail }) => {
          const group = jobs.filter((job) =>
            mode === "photo"
              ? !job.video
              : mode === "ugc"
                ? isUgcModel(job.modelKey)
                : job.video && !isUgcModel(job.modelKey),
          );
          const count = group.filter((j) => j.approved && j.assetId).length;
          const awaiting = group.some((j) => j.assetId && !j.approved);
          return (
            <Link
              key={mode}
              href={studioHref(
                mode,
                workspace,
                project.id,
                mode === "photo"
                  ? "creator"
                  : mode === "video"
                    ? "director"
                    : "",
                frame,
              )}
            >
              <span>
                <Icon size={20} />
              </span>
              <div>
                <b>
                  {t(title)}
                  {mode === "video" && " " + t("· AI Fashion Director")}
                </b>
                <small>
                  {awaiting
                    ? t("Review your saved takes")
                    : count
                      ? t("{count} approved · Open studio", { count })
                      : t(detail)}
                </small>
              </div>
              <ArrowUpRight size={17} />
            </Link>
          );
        })}
      </div>
      {approved.some((j) => !j.video && j.assetId === frame) && (
        <Link
          className={s.outline}
          href={studioHref("video", workspace, project.id, "walk", frame)}
        >
          <Clapperboard size={16} /> {t("Animate approved photo")}
        </Link>
      )}
      <button
        type="button"
        className={s.primary}
        disabled={!approved.length || studio.busy}
        onClick={() =>
          void studio.action(() => campaignPackage(workspace, approved))
        }
      >
        <Download size={16} />
        {studio.busy ? t("Please wait…") : t("Download campaign ZIP")}
      </button>
      <small>
        {approved.length
          ? approved.length +
            " approved " +
            (approved.length === 1 ? "file" : "files") +
            " · Spoken ads include the original MP4, script and SRT."
          : t("Approve a photo, video or ad to unlock the download.")}
      </small>
      <Link className={s.outline} href={studioHref("campaign", workspace)}>
        <Plus size={15} />
        {t("New campaign")}
      </Link>
    </section>
  );
}

export function Campaign(props: Props) {
  const { t } = useLocale();
  const { session, project, product, mode, source, chooseFrame } = props;
  const { workspace, canEdit } = session;
  const ugc = mode === "ugc";
  const studio = useAdvancedStudioJobs(workspace, "studio", project.id);
  const { history, busy, loading, error } = studio;
  const [preferred, pick] = useState<UgcModel>();
  const [focus, select] = useState<string>();
  const [useOriginal, confirmOriginal] = useState(false);
  const preview = useRef<HTMLElement>(null);
  const jobs = history.jobs.filter(
    (j) => j.campaignId === project.id && j.productId === product.id,
  );
  const pending = jobs.find((j) =>
    ["processing", "queued", "requires_reconciliation"].includes(j.state),
  );
  const frames = jobs
    .filter(
      (j) =>
        !j.video &&
        j.approved &&
        j.assetId &&
        j.state === "completed" &&
        (!ugc || j.onModelLook),
    )
    .map((j) => j.assetId!);
  const original = product.asset_id;
  const ads = jobs.filter((j) => isUgcModel(j.modelKey));
  const options = [...new Set([...frames, original])];
  const frame =
    [source, ugc && ads[0]?.sourceId, project.cover, ...options].find(
      (id): id is string => typeof id === "string" && options.includes(id),
    ) || original;
  const takes = ads.filter((j) => j.sourceId === frame);
  const first = takes[0]?.modelKey;
  const model = preferred || (isUgcModel(first) ? first : "ugc-muse");
  const take = focus
    ? takes.find((j) => j.id === focus && j.modelKey === model)
    : takes.find((j) => j.modelKey === model);
  const result =
    ugc && take?.assetId && take.state === "completed" ? take : undefined;
  const ready = frame !== original || useOriginal || takes.length > 0;
  const photo = studioHref("photo", workspace, project.id, "creator");
  const url = (id: string) => assetUrl(workspace, id);
  function switchFrame(id: string) {
    chooseFrame(id);
    select(undefined);
    pick(undefined);
    confirmOriginal(false);
  }
  if (loading)
    return (
      <p role="status" className={s.notice}>
        {t("Opening your campaign…")}
      </p>
    );
  return (
    <>
      {error && (
        <p role="alert" className={s.error}>
          {error}{" "}
          <button
            type="button"
            disabled={busy}
            onClick={() => void studio.refresh()}
          >
            {t("Refresh details")}
          </button>
        </p>
      )}
      {pending && (
        <div className={s.jobNotice} role="status">
          <LoaderCircle size={19} className={s.spin} />
          <span>
            {pending.statusDetail ||
              (pending.state === "requires_reconciliation"
                ? t("Checking the provider response. This job is saved.")
                : "Your " +
                  (isUgcModel(pending.modelKey)
                    ? "ad"
                    : pending.video
                      ? "video"
                      : "photo") +
                  " is rendering. You can return to this campaign later.")}
          </span>
          <button
            className={s.outline}
            type="button"
            disabled={busy}
            onClick={() => void studio.refresh(pending.id)}
          >
            <RotateCw size={14} />
            {t("Check status")}
          </button>
        </div>
      )}
      <div className={s.stage}>
        <section
          className={s.preview}
          ref={preview}
          aria-label={t("Campaign preview")}
        >
          {result ? (
            <SpokenPreview
              key={result.id}
              studio={studio}
              canEdit={canEdit}
              workspace={workspace}
              job={result}
              model={model}
            />
          ) : (
            <div className={s.media}>
              <Image
                alt={
                  frame === original
                    ? t("Original product")
                    : t("Approved campaign photo")
                }
                src={url(frame)}
                fill
                unoptimized
              />
              <span className={s.tag}>
                {frame === original
                  ? t("Original product")
                  : t("Approved photo")}
              </span>
            </div>
          )}
          {ugc && take?.state === "failed" && (
            <p role="status">
              {take.statusDetail ||
                t("The ad could not be created. You can try a new take.")}
            </p>
          )}
          {ugc && takes.some((j) => j.assetId) && (
            <div className={s.history} role="group" aria-label={t("Saved ads")}>
              <button
                type="button"
                aria-pressed={!result}
                onClick={() => select("frame")}
              >
                {t("Creator photo")}
              </button>
              {takes.map(
                (j, i) =>
                  j.assetId &&
                  isUgcModel(j.modelKey) && (
                    <button
                      type="button"
                      key={j.id}
                      aria-pressed={result?.id === j.id}
                      onClick={() => {
                        if (isUgcModel(j.modelKey)) pick(j.modelKey);
                        select(j.id);
                      }}
                    >
                      {j.modelKey === "talking-ad" ? t("Try-on") : t("Intro")}{" "}
                      {takes.length - i}
                      {j.approved && <Check size={13} />}
                    </button>
                  ),
              )}
            </div>
          )}
          {options.length > 1 && (
            <div className={s.frames}>
              <b>{ugc ? t("Creator photo") : t("Campaign photo")}</b>
              <div>
                {options.map((id, i) => (
                  <button
                    key={id}
                    type="button"
                    disabled={busy}
                    aria-label={
                      id === original
                        ? t("Original upload")
                        : "Approved look " + (frames.length - i)
                    }
                    aria-pressed={frame === id}
                    onClick={() => switchFrame(id)}
                  >
                    <Image src={url(id)} alt="" fill unoptimized />
                  </button>
                ))}
              </div>
            </div>
          )}
          {ugc && ready && (
            <div className={s.review}>
              <Link href={photo} className={s.outline}>
                <Camera size={15} />
                {t("New creator photo")}
              </Link>
              <Link
                href={studioHref("video", workspace, project.id, "", frame)}
                className={s.outline}
              >
                <Clapperboard size={15} />
                {t("Animate this photo")}
              </Link>
            </div>
          )}
        </section>
        {!ugc ? (
          <CampaignSteps {...props} studio={studio} frame={frame} jobs={jobs} />
        ) : !ready ? (
          <section className={s.form}>
            <h2>{t("Choose your creator")}</h2>
            <p>
              {t(
                "Start with a photo of an adult wearing your garment. For natural speech, choose a clear face looking at the camera.",
              )}
            </p>
            <Link className={s.primary} href={photo}>
              <Camera size={16} />
              {jobs.some((j) => !j.video && j.assetId && !j.approved)
                ? t("Review creator photo")
                : t("Create a creator photo")}
              <ArrowUpRight size={15} />
            </Link>
            <button
              className={s.outline}
              type="button"
              onClick={() => confirmOriginal(true)}
            >
              {t("My upload already shows a creator")}
            </button>
            <small>
              {t(
                "AI Photography can turn a flat lay into a portrait. Approve it, then choose Make UGC ad.",
              )}
            </small>
          </section>
        ) : (
          <AdForm
            key={frame + model + (take?.id || "")}
            {...props}
            frame={frame}
            studio={studio}
            model={model}
            change={(key) => {
              pick(key);
              select(undefined);
            }}
            take={take}
            pending={!!pending}
            started={() => {
              select(undefined);
              preview.current?.scrollIntoView({ block: "start" });
            }}
          />
        )}
      </div>
    </>
  );
}
