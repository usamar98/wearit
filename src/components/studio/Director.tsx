"use client";
import { useLocale } from "@/components/Locale";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  ArrowRight,
  Check,
  Clapperboard,
  Download,
  ImagePlus,
  LoaderCircle,
  Mic,
  Pencil,
  RefreshCw,
  Sparkles,
} from "lucide-react";
import {
  studioRequest,
  useAdvancedStudioJobs,
} from "@/components/brands/useAdvancedStudioJobs";
import { assetUrl } from "@/lib/brands/content";
import { saveWorkspace } from "@/lib/brands/merchant-journey";
import {
  findStudioQuote,
  type PublicJob,
  type StudioQuote,
} from "@/lib/brands/fal-contract";
import {
  studioHref,
  type StudioProject,
  type StudioSession,
} from "@/lib/brands/fashion-studio";
import {
  defaultDirectorBrief,
  directorBriefSchema,
  directorLengths,
  directorMotion,
  directorShots,
  directorVideoFields,
  directorVideoModel,
  shotPreset,
  type DirectorBrief,
} from "@/lib/brands/fashion-director";
import {
  cameraLabels,
  cameraKeys,
  cameraMoves,
  engineNames,
  videoEngines,
  photoEngines,
  motionReference,
  type PhotoEngine,
} from "@/lib/brands/studio-engines";
import { upload } from "./StyleSelect";
import {
  DirectorPicker,
  reference,
  ReferenceCard,
  type Choice,
  type ReferenceKind,
} from "./DirectorPicker";
import s from "./studio.module.css";
import d from "./director.module.css";

type Props = {
  preset?: string;
  session: StudioSession;
  project: StudioProject;
  product: { id: string; name: string; asset_id: string };
  chooseFrame: (frame: string) => void;
};
type Studio = ReturnType<typeof useAdvancedStudioJobs>;
type Take = PublicJob & { director: DirectorBrief };
type Work = Props & {
  studio: Studio;
  blocked: boolean;
  onStart: (previewId?: string) => void;
};
const cost = (locale: string) =>
  new Intl.NumberFormat(locale, {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 3,
  });

function Price({
  quote,
  studio,
  label,
  workspace,
}: {
  quote?: StudioQuote;
  studio: Studio;
  label: string;
  workspace: string;
}) {
  const { t, locale } = useLocale();
  if (!quote)
    return (
      <p className={s.notice}>
        {t("Pricing is unavailable.")}{" "}
        <button
          type="button"
          disabled={studio.busy}
          onClick={() => void studio.refresh()}
        >
          {t("Check again")}
        </button>
      </p>
    );
  const credits = studio.history.complimentary ? 0 : quote.credits;
  return (
    <div className={d.price}>
      <div>
        <b>{label}</b>
        <strong>
          {credits === null
            ? "—"
            : credits + " " + t(credits === 1 ? "credit" : "credits")}
        </strong>
      </div>
      <small>
        {t("Estimated provider cost")} {cost(locale).format(quote.estimatedUsd)}
        {studio.history.complimentary ? " " + t("· Complimentary access") : ""}
      </small>
      {!quote.enabled && (
        <p className={s.notice}>
          {quote.reason && t(quote.reason)}{" "}
          {quote.billingRequired ? (
            <Link href={"/brands/billing?workspace=" + workspace}>
              {t("View billing")}
            </Link>
          ) : (
            <button
              type="button"
              disabled={studio.busy}
              onClick={() => void studio.refresh()}
            >
              {t("Check again")}
            </button>
          )}
        </p>
      )}
    </div>
  );
}

function confirmation(work: Work, quote: StudioQuote, brief: DirectorBrief) {
  return {
    workspaceId: work.session.workspace,
    productId: work.product.id,
    campaignId: work.project.id,
    director: brief,
    ratio: brief.ratio,
    rightsConfirmed: true,
    confirmCredits: quote.credits,
    confirmUsd: quote.estimatedUsd,
    confirmPremium: quote.premium,
    confirmVideo: quote.mode === "video",
  };
}

function SceneEditor(
  work: Work & {
    initial: DirectorBrief;
    previous: DirectorBrief[];
    cancel?: () => void;
  },
) {
  const { t } = useLocale();
  const { session, studio, initial, blocked, previous, onStart, cancel } = work;
  const { workspace } = session;
  const [brief, revise] = useState<DirectorBrief>(initial);
  const [picker, open] = useState<ReferenceKind>();
  const [files, setFiles] = useState<
    Partial<Record<ReferenceKind, { file: File; url: string }>>
  >({});
  const [permission, confirm] = useState(false);
  const [preparing, prepare] = useState(false);
  const [error, warn] = useState("");
  const uploads = useRef(new Map<File, string>());
  const lock = useRef(false);
  const modelUrl = files.model?.url,
    placeUrl = files.location?.url;
  useEffect(
    () => () => {
      if (modelUrl) URL.revokeObjectURL(modelUrl);
    },
    [modelUrl],
  );
  useEffect(
    () => () => {
      if (placeUrl) URL.revokeObjectURL(placeUrl);
    },
    [placeUrl],
  );
  const [quality, setQuality] = useState<PhotoEngine>("banana-3");
  const [clip, chooseClip] = useState<{ file: File; url: string }>();
  const [reading, read] = useState(false);
  useEffect(
    () => () => {
      if (clip) URL.revokeObjectURL(clip.url);
    },
    [clip],
  );
  const motion = motionReference(brief.engine);
  const maxSeconds =
    brief.engine === "motion-transfer"
      ? 10
      : brief.engine === "video-kling45" || brief.engine === "video-draft"
        ? 45
        : 30;
  const quote = findStudioQuote(studio.history.quotes, quality);
  const videoQuote = findStudioQuote(
    studio.history.quotes,
    directorVideoModel(brief),
    brief.seconds,
  );
  const unavailable = blocked || preparing;
  const missing =
    (brief.shot === "custom" && !brief.prompt.trim()) ||
    (motion && (reading || (!brief.motionAssetId && !clip)));
  const finishQuote = findStudioQuote(
    studio.history.quotes,
    "video-finish",
    brief.seconds,
  );
  function edit(changes: Partial<DirectorBrief>) {
    confirm(false);
    warn("");
    revise({ ...brief, ...changes });
  }
  function select(choice: Choice) {
    if (!picker) return;
    setFiles({
      ...files,
      [picker]: choice.file
        ? { file: choice.file, url: URL.createObjectURL(choice.file) }
        : undefined,
    });
    edit(
      picker === "location"
        ? { location: choice.id, place: choice.place }
        : { model: choice.id },
    );
    open(undefined);
  }
  async function persist(kind: ReferenceKind) {
    const file = files[kind]?.file;
    if (!file) return brief[kind];
    const cached = uploads.current.get(file);
    if (cached) return cached;
    const asset = await upload(
      workspace,
      file,
      kind === "model" ? "Director model" : "Director location",
      kind,
    );
    uploads.current.set(file, asset.id);
    return asset.id;
  }
  async function generate(event: FormEvent) {
    event.preventDefault();
    if (
      lock.current ||
      !permission ||
      unavailable ||
      missing ||
      !quote?.enabled ||
      !quote.credits
    )
      return;
    lock.current = true;
    prepare(true);
    warn("");
    try {
      const model = await persist("model");
      const location = await persist("location");
      let motionAssetId = brief.motionAssetId;
      if (motion && clip) {
        const cached = uploads.current.get(clip.file);
        if (cached) motionAssetId = cached;
        else {
          const asset = await upload(
            workspace,
            clip.file,
            "Director movement",
            "video",
          );
          if (
            Math.ceil(Number(asset.metadata?.durationSeconds)) !== brief.seconds
          )
            throw new Error(
              "The file and player disagree on timing. Export a constant-frame-rate MP4 and choose it again.",
            );
          motionAssetId = asset.id;
          uploads.current.set(clip.file, asset.id);
        }
      }
      const scene = directorBriefSchema.parse({
        ...brief,
        model,
        location,
        motionAssetId,
      });
      const ok = await studio.submit({
        ...confirmation(work, quote, scene),
        model: quality,
      });
      if (ok) onStart();
    } catch (e) {
      warn(e instanceof Error ? e.message : "The preview could not start.");
    } finally {
      lock.current = false;
      prepare(false);
    }
  }
  return (
    <>
      <form className={s.form + " " + d.controls} onSubmit={generate}>
        <div className={d.formTitle}>
          <h2>{t("Set the scene")}</h2>
          {cancel && (
            <button type="button" disabled={preparing} onClick={cancel}>
              {t("Back to preview")}
            </button>
          )}
        </div>
        <div className={d.choices}>
          {(["model", "location"] as const).map((kind) => {
            const selected = reference(
              workspace,
              kind,
              brief[kind],
              brief.place,
            );
            return (
              <ReferenceCard
                key={kind}
                label={kind === "model" ? t("Model") : t("Location")}
                name={
                  files[kind]
                    ? t(kind === "model" ? "Your model" : "Your location")
                    : brief[kind] === "custom"
                      ? selected.label
                      : t(selected.label)
                }
                image={files[kind]?.url || selected.image}
                open={() => open(kind)}
                disabled={unavailable}
              />
            );
          })}
        </div>
        <fieldset disabled={unavailable} className={d.styles}>
          <legend>{t("Video style")}</legend>
          <div>
            {directorShots.map((option) => (
              <button
                type="button"
                key={option.id}
                aria-pressed={option.id === brief.shot}
                onClick={() => edit({ shot: option.id })}
              >
                {t(option.name)}
              </button>
            ))}
          </div>
        </fieldset>
        <label className={s.field}>
          {t("Describe the video")}
          <textarea
            aria-label={t("Describe the video")}
            rows={3}
            maxLength={300}
            disabled={unavailable}
            required={brief.shot === "custom"}
            value={brief.prompt}
            onChange={(e) => edit({ prompt: e.target.value })}
            placeholder={
              brief.shot === "custom"
                ? t("Describe what the model does and how the camera moves…")
                : directorMotion({ ...brief, prompt: "" })
            }
          />
          <span>
            {brief.shot === "custom"
              ? t("Describe the movement for your custom shot.")
              : t("Leave blank to use the suggested movement.")}
          </span>
        </label>
        <label className={s.field}>
          {t("Video engine")}
          <select
            value={brief.engine || "classic"}
            disabled={unavailable}
            onChange={(e) => {
              const engine = e.target.value as DirectorBrief["engine"];
              chooseClip(undefined);
              read(false);
              edit({
                engine,
                motionAssetId: undefined,
                seconds: Math.max(
                  5,
                  Math.min(
                    brief.seconds,
                    engine === "video-kling45" || engine === "video-draft"
                      ? 45
                      : 30,
                  ),
                ),
              });
            }}
          >
            {videoEngines.map((key) => (
              <option key={key} value={key}>
                {engineNames[key]}
              </option>
            ))}
          </select>
        </label>
        {motion && (
          <div className={d.motionUpload}>
            <label className={s.field}>
              {t("Movement reference")}
              <span>
                {t("One visible adult, head to toe. MP4 · 3–")}
                {maxSeconds}
                {t(
                  "s · up to 3 MB. The reference controls timing. Audio is removed.",
                )}
              </span>
              <input
                type="file"
                accept="video/mp4"
                disabled={unavailable}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  edit({ motionAssetId: undefined });
                  chooseClip(undefined);
                  read(false);
                  if (!file) return;
                  if (
                    file.size > 3 * 1024 * 1024 ||
                    !file.size ||
                    file.type !== "video/mp4"
                  ) {
                    warn("Choose an MP4 up to 3 MB.");
                    e.target.value = "";
                    return;
                  }
                  read(true);
                  chooseClip({ file, url: URL.createObjectURL(file) });
                }}
              />
            </label>
            {(clip || brief.motionAssetId) && (
              <video
                key={clip?.url || brief.motionAssetId}
                controls
                muted
                playsInline
                preload="metadata"
                aria-label={t("Movement reference preview")}
                src={clip?.url || assetUrl(workspace, brief.motionAssetId!)}
                onError={() => {
                  read(false);
                  warn("Choose a playable MP4.");
                  chooseClip(undefined);
                }}
                onLoadedMetadata={(e) => {
                  if (!clip) return;
                  const seconds = e.currentTarget.duration;
                  read(false);
                  if (
                    !Number.isFinite(seconds) ||
                    seconds < 3 ||
                    seconds > maxSeconds
                  ) {
                    chooseClip(undefined);
                    warn(
                      "Choose a movement reference between 3 and " +
                        maxSeconds +
                        " seconds.",
                    );
                    return;
                  }
                  edit({ seconds: Math.ceil(seconds) });
                }}
              />
            )}
          </div>
        )}
        {brief.engine !== "motion-transfer" && (
          <fieldset disabled={unavailable} className={d.styles}>
            <legend>{t("Camera movement")}</legend>
            <div>
              {cameraKeys.map((key) => (
                <button
                  key={key}
                  type="button"
                  aria-pressed={key === (brief.camera || "auto")}
                  onClick={() => edit({ camera: key })}
                >
                  {t(cameraLabels[key])}
                </button>
              ))}
            </div>
            <small>{t(cameraMoves[brief.camera || "auto"])}</small>
          </fieldset>
        )}
        <div className={s.pair + " " + d.formatPair}>
          <label className={s.field}>
            {t("Format")}
            <select
              aria-label={t("Video format")}
              value={brief.ratio}
              disabled={unavailable}
              onChange={(event) =>
                edit({ ratio: event.target.value as DirectorBrief["ratio"] })
              }
            >
              <option value="9:16">{t("9:16 · Vertical")}</option>
              <option value="16:9">{t("16:9 · Wide")}</option>
            </select>
          </label>
          <label className={s.field}>
            {t("Duration")}
            <select
              aria-label={t("Video duration")}
              value={brief.seconds}
              disabled={unavailable || motion}
              onChange={(event) =>
                edit({
                  seconds: Number(
                    event.target.value,
                  ) as DirectorBrief["seconds"],
                })
              }
            >
              {(motion
                ? [brief.seconds]
                : directorLengths.filter((n) => n <= maxSeconds)
              ).map((n) => (
                <option key={n} value={n}>
                  {motion && missing ? t("From clip") : n + " seconds"}
                </option>
              ))}
            </select>
          </label>
        </div>
        <label className={s.field}>
          {t("Preview quality")}
          <select
            disabled={unavailable}
            value={quality}
            onChange={(e) => {
              setQuality(e.target.value as PhotoEngine);
              confirm(false);
            }}
          >
            {Object.entries(photoEngines).map(([id, label]) => (
              <option key={id} value={id}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <div className={d.prices}>
          <Price
            quote={quote}
            studio={studio}
            workspace={workspace}
            label={t("Still preview · Now")}
          />
          {motion && missing ? (
            <p>{t("Select a movement clip for the video price.")}</p>
          ) : (
            <Price
              quote={videoQuote}
              studio={studio}
              workspace={workspace}
              label={
                brief.seconds +
                (brief.engine === "video-draft"
                  ? t("s draft · After approval")
                  : t("s video · After approval"))
              }
            />
          )}
          {brief.engine === "video-draft" && (
            <Price
              label={t("Optional 1080p finish · Separate charge")}
              quote={finishQuote}
              studio={studio}
              workspace={workspace}
            />
          )}
        </div>
        {session.canEdit && (
          <>
            <label className={s.permission}>
              <input
                type="checkbox"
                checked={permission}
                disabled={unavailable || !quote?.enabled}
                onChange={(event) => confirm(event.target.checked)}
              />
              {t("I have commercial rights to these")}{" "}
              {motion ? t("images and video") : t("images")}{" "}
              {t(
                "and permission from any adult model shown. I approve the preview cost.",
              )}
            </label>
            {error && (
              <p role="alert" className={s.error}>
                {error}
              </p>
            )}
            <button
              className={s.primary}
              type="submit"
              disabled={
                unavailable ||
                !permission ||
                !quote?.enabled ||
                !quote.credits ||
                missing
              }
            >
              <Sparkles size={16} />
              {preparing ? t("Preparing your scene…") : t("Generate preview")}
            </button>
          </>
        )}
      </form>
      {picker && (
        <DirectorPicker
          kind={picker}
          workspace={workspace}
          previous={previous}
          id={brief[picker]}
          place={brief.place}
          onPick={select}
          onClose={() => open(undefined)}
        />
      )}
    </>
  );
}

function SceneReview(
  work: Work & {
    preview: Take;
    film?: Take;
    ready: boolean;
    edit: () => void;
    showPhoto: () => void;
    showFilm?: () => void;
  },
) {
  const { t, locale } = useLocale();
  const {
    preview,
    film,
    ready,
    session,
    studio,
    blocked,
    edit,
    onStart,
    chooseFrame,
    project,
    showPhoto,
    showFilm,
  } = work;
  const { workspace, canEdit } = session;
  const router = useRouter();
  const [permission, confirm] = useState(false);
  const [renderEngine, setRenderEngine] = useState(preview.director.engine);
  const brief: DirectorBrief = film?.director || {
    ...preview.director,
    engine: renderEngine,
  };
  const alternatives = videoEngines.filter(
    (id) =>
      motionReference(id) === !!brief.motionAssetId &&
      (id === "motion-transfer"
        ? brief.seconds <= 10
        : brief.seconds <= 30 ||
          id === "video-kling45" ||
          id === "video-draft"),
  );
  const model = reference(workspace, "model", brief.model);
  const place = reference(workspace, "location", brief.location, brief.place);
  const finishing = film?.modelKey === "video-draft";
  const [now, tick] = useState(() => Date.now());
  const until = finishing ? film.draftExpiresAt : undefined;
  useEffect(() => {
    if (!until || until <= now) return;
    const timer = window.setTimeout(
      () => tick(Date.now()),
      Math.min(2147483647, Math.max(0, until - Date.now())),
    );
    return () => window.clearTimeout(timer);
  }, [now, until]);
  const expired = finishing && (!until || until <= now);
  const alreadyFinished =
    finishing &&
    studio.history.jobs.some(
      (j) => j.draftAssetId === film.assetId && !!j.assetId,
    );
  const videoQuote = findStudioQuote(
    studio.history.quotes,
    finishing ? "video-finish" : directorVideoModel(brief),
    brief.seconds,
  );
  const job = film || preview;
  const issue = job.review?.status === "open";
  async function approve() {
    if (blocked || !ready || !job.assetId || issue) return;
    if (film) {
      await studio.review(film, { action: "approve" });
      return;
    }
    const asset = job.assetId;
    await studio.action(async () => {
      await studioRequest(assetUrl(workspace, asset), {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "approve" }),
      });
      await saveWorkspace({
        action: "selectCampaignPhoto",
        workspace,
        campaign: project.id,
        asset,
      });
      chooseFrame(asset);
      await studio.reloadHistory();
      router.refresh();
    });
  }
  async function generate() {
    if (
      !preview.approved ||
      !preview.assetId ||
      !ready ||
      !permission ||
      !videoQuote?.enabled ||
      !videoQuote.credits ||
      blocked
    )
      return;
    const ok = await studio.submit({
      ...confirmation(work, videoQuote, brief),
      ...(finishing
        ? {
            model: "video-finish",
            draftAssetId: film.assetId,
            durationSeconds: brief.seconds,
          }
        : directorVideoFields(brief)),
      sourceAssetId: preview.assetId,
    });
    if (ok) {
      confirm(false);
      onStart(preview.id);
    }
  }
  return (
    <section className={s.form + " " + d.controls}>
      <div className={d.formTitle}>
        <h2>
          {film
            ? film.approved
              ? t("Video approved")
              : t("Review your video")
            : preview.approved
              ? t("Your preview is approved")
              : t("Review the preview")}
        </h2>
        {canEdit && (
          <button type="button" disabled={blocked} onClick={edit}>
            <Pencil size={13} />
            {t("Edit scene")}
          </button>
        )}
      </div>
      <div className={d.recap}>
        <ReferenceCard
          label={t("Model")}
          name={t(model.label)}
          image={model.image}
        />
        <ReferenceCard
          label={t("Location")}
          name={brief.location === "custom" ? place.label : t(place.label)}
          image={place.image}
        />
      </div>
      <div className={d.direction}>
        <b>
          {t(shotPreset(brief.shot).name)} · {brief.ratio} · {brief.seconds}
          {t("s")}
        </b>
        {brief.place && <p>{brief.place}</p>}
        <p>{directorMotion(brief)}</p>
        <p>{film?.model || engineNames[brief.engine || "classic"]}</p>
        {finishing && (
          <p>
            {expired
              ? t("This draft has expired.")
              : alreadyFinished
                ? t("The 1080p version is saved with this campaign.")
                : t("Finish by {date}. Approving the draft is free.", {
                    date: new Date(film.draftExpiresAt!).toLocaleDateString(
                      locale,
                    ),
                  })}
          </p>
        )}
      </div>
      {issue ? (
        <p role="status" className={s.notice}>
          {t(
            "This take has a garment issue. Select another take or edit the scene.",
          )}
        </p>
      ) : !job.approved ? (
        <>
          <p>
            {film
              ? t("Check the movement, face, fabric and fit before approving.")
              : t(
                  "Check the garment, model and setting. Approval saves this frame to your campaign. You’ll confirm the video cost separately.",
                )}
          </p>
          {canEdit && (
            <button
              type="button"
              className={s.primary}
              disabled={blocked || !ready}
              onClick={approve}
            >
              <Check size={17} />
              {finishing
                ? t("Approve draft")
                : film
                  ? t("Approve video")
                  : t("Approve preview")}
            </button>
          )}
        </>
      ) : (
        <>
          {(!film || (finishing && !expired && !alreadyFinished)) && (
            <>
              {!film && (
                <label className={s.field}>
                  {t("Render engine")}
                  <select
                    disabled={blocked}
                    value={brief.engine || "classic"}
                    onChange={(e) => {
                      setRenderEngine(
                        e.target.value as DirectorBrief["engine"],
                      );
                      confirm(false);
                    }}
                  >
                    {alternatives.map((id) => (
                      <option value={id} key={id}>
                        {engineNames[id]}
                      </option>
                    ))}
                  </select>
                  <span>
                    {t(
                      "Changing the engine keeps your approved frame and direction.",
                    )}
                  </span>
                </label>
              )}
              <Price
                quote={videoQuote}
                studio={studio}
                label={
                  brief.seconds +
                  "s MP4 · " +
                  (finishing
                    ? t("1080p finish")
                    : brief.engine === "video-draft"
                      ? t("480p draft")
                      : brief.ratio)
                }
                workspace={workspace}
              />
              {videoQuote?.enabled && canEdit && (
                <>
                  <label className={s.permission}>
                    <input
                      type="checkbox"
                      checked={permission}
                      disabled={blocked}
                      onChange={(event) => confirm(event.target.checked)}
                    />
                    {t(
                      "I have permission to animate this approved frame and confirm the video cost.",
                    )}
                  </label>
                  <button
                    type="button"
                    className={s.primary}
                    onClick={generate}
                    disabled={blocked || !ready || !permission}
                  >
                    <Clapperboard size={16} />
                    {finishing
                      ? t("Render 1080p finish")
                      : brief.engine === "video-draft"
                        ? t("Generate 480p draft")
                        : showFilm
                          ? t("Generate another video")
                          : t("Generate video")}
                  </button>
                </>
              )}
            </>
          )}
          <a
            download
            className={film ? s.primary : s.outline}
            href={assetUrl(workspace, job.assetId!) + "&download=1"}
          >
            <Download size={16} />
            {film ? t("Download video") : t("Download preview")}
          </a>
          <div className={s.review}>
            <Link
              href={studioHref(
                "ugc",
                workspace,
                project.id,
                "",
                preview.assetId!,
              )}
              className={s.outline}
            >
              <Mic size={15} />
              {t("Make UGC ad")}
            </Link>
            <Link
              href={studioHref(
                "campaign",
                workspace,
                project.id,
                "",
                preview.assetId!,
              )}
              className={s.outline}
            >
              {t("Open campaign")}
              <ArrowRight size={15} />
            </Link>
          </div>
        </>
      )}
      {film && (
        <button type="button" className={s.outline} onClick={showPhoto}>
          {t("View approved preview")}
        </button>
      )}
      {!film && showFilm && (
        <button type="button" className={s.outline} onClick={showFilm}>
          {t("View saved video")}
        </button>
      )}
    </section>
  );
}

export function Director(props: Props) {
  const { t } = useLocale();
  const { session, project, product } = props;
  const preset = props.preset?.split("-")[1];
  const initial: DirectorBrief = {
    ...defaultDirectorBrief,
    shot: directorShots.find((s) => s.id === preset)?.id || "runway",
    camera:
      preset === "street" ? "track" : preset === "editorial" ? "orbit" : "auto",
    engine:
      preset === "motion"
        ? "video-motion"
        : preset === "draft"
          ? "video-draft"
          : "video-muse",
  };
  const { workspace } = session;
  const studio = useAdvancedStudioJobs(workspace, "studio", project.id);
  const { history, loading, busy, error } = studio;
  const [editing, edit] = useState(false);
  const [selection, select] = useState<string>();
  const [movie, watch] = useState<string>();
  const [compare, showProduct] = useState(false);
  const [media, setMedia] = useState<{ id: string; loaded: boolean }>();
  const stage = useRef<HTMLDivElement>(null);
  const jobs = history.jobs.filter(
    (job) => job.campaignId === project.id && job.productId === product.id,
  );
  const takes = jobs.filter((job): job is Take => !!job.director);
  const previews = takes.filter((job) => !job.video);
  const pending = jobs.find((job) =>
    ["processing", "queued", "requires_reconciliation"].includes(job.state),
  );
  // On a return visit, resume the latest shot even if it animated an older preview.
  const latest = takes[0];
  const preview =
    previews.find((job) => job.id === selection) ||
    (latest?.video &&
      previews.find((job) => job.assetId === latest.sourceId)) ||
    previews[0];
  const still =
    preview?.assetId && preview.state === "completed" ? preview : undefined;
  const clips = still
    ? takes.filter(
        (job) =>
          job.video &&
          job.sourceId === still.assetId &&
          job.assetId &&
          job.state === "completed",
      )
    : [];
  const film =
    movie === undefined ? clips[0] : clips.find((job) => job.id === movie);
  const active = !editing && still;
  const result = active && film;
  const selectedAsset = active && !compare ? still.assetId : product.asset_id;
  const visibleId = active && !compare ? (result || still).id : undefined;
  const ready = visibleId && media?.id === visibleId ? media.loaded : undefined;
  function mediaStatus(loaded: boolean) {
    if (visibleId) setMedia({ id: visibleId, loaded });
  }
  const blocked = !!pending || busy || !session.canEdit;
  function resetView() {
    watch(undefined);
    showProduct(false);
    edit(false);
    stage.current?.scrollIntoView({ block: "start" });
  }
  function started(previewId?: string) {
    select(previewId);
    resetView();
  }
  const work = { ...props, studio, blocked, onStart: started };
  const failed = takes.find(
    (j) =>
      j.state === "failed" &&
      (j.id === preview?.id || (!!still && j.sourceId === still.assetId)),
  );
  if (loading)
    return (
      <p role="status" className={s.notice}>
        {t("Opening your scene…")}
      </p>
    );
  return (
    <div ref={stage} className={d.director}>
      <ol className={d.progress} aria-label={t("Director progress")}>
        {["Set the scene", "Approve preview", "Create video"].map((step, i) => {
          const current = !active ? 0 : still.approved ? 2 : 1;
          return (
            <li
              key={step}
              aria-current={current === i ? "step" : undefined}
              data-done={i < current || (i === 2 && result && result.approved)}
            >
              <span>
                {i < current || (i === 2 && result && result.approved) ? (
                  <Check size={13} />
                ) : (
                  i + 1
                )}
              </span>
              {t(step)}
            </li>
          );
        })}
      </ol>
      {error && (
        <p className={s.error} role="alert">
          {error}{" "}
          <button type="button" onClick={() => void studio.refresh()}>
            {t("Refresh details")}
          </button>
        </p>
      )}
      {failed && takes[0] === failed && !editing && (
        <p className={s.notice} role="status">
          {failed.statusDetail ||
            t("The last render failed. Review your scene before retrying.")}
        </p>
      )}
      <div className={s.stage}>
        <section
          className={s.preview + " " + d.board}
          aria-label={t("Director preview")}
        >
          <div className={s.media}>
            {result && !compare ? (
              <video
                key={result.assetId}
                src={assetUrl(workspace, result.assetId!)}
                preload="metadata"
                onLoadedMetadata={() => mediaStatus(true)}
                onError={() => mediaStatus(false)}
                playsInline
                controls
                aria-label={t("Director video preview")}
              />
            ) : (
              <Image
                key={selectedAsset}
                src={assetUrl(workspace, selectedAsset!)}
                fill
                unoptimized
                onLoad={() => mediaStatus(true)}
                onError={() => mediaStatus(false)}
                alt={
                  active && !compare
                    ? t("Generated opening frame")
                    : t("Original garment")
                }
              />
            )}
            <span className={s.tag}>
              {!active || compare
                ? t("Original garment")
                : result
                  ? t("Video") + " · " + result.director.seconds + "s"
                  : still.approved
                    ? t("Approved preview")
                    : t("Opening frame")}
            </span>
            {active && (
              <button
                type="button"
                className={s.compareButton}
                onClick={() => {
                  setMedia(undefined);
                  showProduct(!compare);
                }}
              >
                {compare ? t("Show result") : t("Compare")}
              </button>
            )}
            {pending && (
              <div role="status" className={s.pending}>
                <LoaderCircle size={18} className={s.spin} />
                <span>
                  {pending.statusDetail ||
                    (pending.state === "requires_reconciliation"
                      ? t(
                          "This job needs provider review. Your request is saved.",
                        )
                      : "Creating your " +
                        (pending.video ? "video" : "preview") +
                        ". You can reopen this campaign later.")}
                </span>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void studio.refresh(pending.id)}
                >
                  <RefreshCw size={14} />
                  {t("Check status")}
                </button>
              </div>
            )}
          </div>
          {ready === false && (
            <p role="alert" className={s.error}>
              {t(
                "This take couldn’t load. Reload the page to view the saved result.",
              )}
            </p>
          )}
          <div className={s.review}>
            <b className={d.productName}>{product.name}</b>
            <Link
              className={s.outline}
              href={studioHref("video", workspace, "", "director")}
            >
              <ImagePlus size={15} />
              {t("New product")}
            </Link>
          </div>
          {previews.some((p) => p.assetId) && (
            <div
              className={s.history}
              role="group"
              aria-label={t("Director takes")}
            >
              {previews.map(
                (item, i) =>
                  item.assetId && (
                    <button
                      type="button"
                      key={item.id}
                      disabled={busy}
                      aria-pressed={
                        !!active && !result && preview.id === item.id
                      }
                      onClick={() => {
                        select(item.id);
                        resetView();
                        watch("");
                        if (item.approved) props.chooseFrame(item.assetId!);
                      }}
                    >
                      {t("Preview")} {previews.length - i}
                      {item.approved && <Check size={13} />}
                    </button>
                  ),
              )}
              {clips.map((item, i) => (
                <button
                  type="button"
                  key={item.id}
                  disabled={busy}
                  aria-pressed={!!result && result.id === item.id}
                  onClick={() => {
                    resetView();
                    watch(item.id);
                  }}
                >
                  {t("Video")} {clips.length - i}
                  {item.approved && <Check size={13} />}
                </button>
              ))}
            </div>
          )}
        </section>
        {active ? (
          <SceneReview
            key={still.id + (film?.id || "")}
            {...work}
            preview={still}
            film={film}
            ready={!!ready}
            edit={() => {
              edit(true);
              showProduct(false);
            }}
            showPhoto={() => {
              watch("");
              showProduct(false);
            }}
            showFilm={
              clips.length
                ? () => {
                    watch(undefined);
                    showProduct(false);
                  }
                : undefined
            }
          />
        ) : (
          <SceneEditor
            key={preview?.id || "empty"}
            {...work}
            initial={preview?.director || initial}
            previous={previews.map((p) => p.director)}
            cancel={still ? () => edit(false) : undefined}
          />
        )}
      </div>
    </div>
  );
}
