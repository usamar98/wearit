"use client";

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
const cost = new Intl.NumberFormat("en-US", {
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
  if (!quote)
    return (
      <p className={s.notice}>
        Pricing is unavailable.{" "}
        <button
          type="button"
          disabled={studio.busy}
          onClick={() => void studio.refresh()}
        >
          Check again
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
            : credits + " " + (credits === 1 ? "credit" : "credits")}
        </strong>
      </div>
      <small>
        Estimated provider cost {cost.format(quote.estimatedUsd)}
        {studio.history.complimentary ? " · Complimentary access" : ""}
      </small>
      {!quote.enabled && (
        <p className={s.notice}>
          {quote.reason}{" "}
          {quote.billingRequired ? (
            <Link href={"/brands/billing?workspace=" + workspace}>
              View billing
            </Link>
          ) : (
            <button
              type="button"
              disabled={studio.busy}
              onClick={() => void studio.refresh()}
            >
              Check again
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
  const quote = findStudioQuote(studio.history.quotes, "standard");
  const videoQuote = findStudioQuote(
    studio.history.quotes,
    directorVideoModel(brief),
    brief.seconds,
  );
  const unavailable = blocked || preparing;
  const missing = brief.shot === "custom" && !brief.prompt.trim();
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
      const scene = directorBriefSchema.parse({ ...brief, model, location });
      const ok = await studio.submit({
        ...confirmation(work, quote, scene),
        model: "standard",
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
          <h2>Set the scene</h2>
          {cancel && (
            <button type="button" disabled={preparing} onClick={cancel}>
              Back to preview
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
                label={kind === "model" ? "Model" : "Location"}
                name={files[kind] ? "Your " + kind : selected.label}
                image={files[kind]?.url || selected.image}
                open={() => open(kind)}
                disabled={unavailable}
              />
            );
          })}
        </div>
        <fieldset disabled={unavailable} className={d.styles}>
          <legend>Video style</legend>
          <div>
            {directorShots.map((option) => (
              <button
                type="button"
                key={option.id}
                aria-pressed={option.id === brief.shot}
                onClick={() => edit({ shot: option.id })}
              >
                {option.name}
              </button>
            ))}
          </div>
        </fieldset>
        <label className={s.field}>
          Describe the video
          <textarea
            aria-label="Describe the video"
            rows={3}
            maxLength={300}
            disabled={unavailable}
            required={brief.shot === "custom"}
            value={brief.prompt}
            onChange={(e) => edit({ prompt: e.target.value })}
            placeholder={
              brief.shot === "custom"
                ? "Describe what the model does and how the camera moves…"
                : directorMotion({ ...brief, prompt: "" })
            }
          />
          <span>
            {brief.shot === "custom"
              ? "Describe the movement for your custom shot."
              : "Leave blank to use the suggested movement."}
          </span>
        </label>
        <div className={s.pair + " " + d.formatPair}>
          <label className={s.field}>
            Format
            <select
              aria-label="Video format"
              value={brief.ratio}
              disabled={unavailable}
              onChange={(event) =>
                edit({ ratio: event.target.value as DirectorBrief["ratio"] })
              }
            >
              <option value="9:16">9:16 · Vertical</option>
              <option value="16:9">16:9 · Wide</option>
            </select>
          </label>
          <label className={s.field}>
            Duration
            <select
              aria-label="Video duration"
              value={brief.seconds}
              disabled={unavailable}
              onChange={(event) =>
                edit({
                  seconds: Number(
                    event.target.value,
                  ) as DirectorBrief["seconds"],
                })
              }
            >
              {directorLengths.map((n) => (
                <option key={n} value={n}>
                  {n} seconds
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className={d.prices}>
          <Price
            quote={quote}
            studio={studio}
            workspace={workspace}
            label="Still preview · Now"
          />
          <Price
            quote={videoQuote}
            studio={studio}
            workspace={workspace}
            label={brief.seconds + "s video · After approval"}
          />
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
              I have commercial rights to these images and permission from any
              adult model shown. I approve the preview cost.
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
              {preparing ? "Preparing your scene…" : "Generate preview"}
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
  const brief = preview.director;
  const model = reference(workspace, "model", brief.model);
  const place = reference(workspace, "location", brief.location, brief.place);
  const videoQuote = findStudioQuote(
    studio.history.quotes,
    directorVideoModel(brief),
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
      ...directorVideoFields(brief),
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
              ? "Video approved"
              : "Review your video"
            : preview.approved
              ? "Your preview is approved"
              : "Review the preview"}
        </h2>
        {canEdit && (
          <button type="button" disabled={blocked} onClick={edit}>
            <Pencil size={13} />
            Edit scene
          </button>
        )}
      </div>
      <div className={d.recap}>
        <ReferenceCard label="Model" name={model.label} image={model.image} />
        <ReferenceCard
          label="Location"
          name={place.label}
          image={place.image}
        />
      </div>
      <div className={d.direction}>
        <b>
          {shotPreset(brief.shot).name} · {brief.ratio} · {brief.seconds}s
        </b>
        {brief.place && <p>{brief.place}</p>}
        <p>{brief.prompt || directorMotion(brief)}</p>
      </div>
      {issue ? (
        <p role="status" className={s.notice}>
          This take has a garment issue. Select another take or edit the scene.
        </p>
      ) : !job.approved ? (
        <>
          <p>
            {film
              ? "Check the movement, face, fabric and fit before approving."
              : "Check the garment, model and setting. Approval saves this frame to your campaign. You’ll confirm the video cost separately."}
          </p>
          {canEdit && (
            <button
              type="button"
              className={s.primary}
              disabled={blocked || !ready}
              onClick={approve}
            >
              <Check size={17} />
              {film ? "Approve video" : "Approve preview"}
            </button>
          )}
        </>
      ) : (
        <>
          {!film && (
            <>
              <Price
                quote={videoQuote}
                studio={studio}
                label={brief.seconds + "s MP4 · " + brief.ratio}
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
                    I have permission to animate this approved frame and confirm
                    the video cost.
                  </label>
                  <button
                    type="button"
                    className={s.primary}
                    onClick={generate}
                    disabled={blocked || !ready || !permission}
                  >
                    <Clapperboard size={16} />
                    {showFilm ? "Generate another video" : "Generate video"}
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
            {film ? "Download video" : "Download preview"}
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
              Make UGC ad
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
              Open campaign
              <ArrowRight size={15} />
            </Link>
          </div>
        </>
      )}
      {film && (
        <button type="button" className={s.outline} onClick={showPhoto}>
          View approved preview
        </button>
      )}
      {!film && showFilm && (
        <button type="button" className={s.outline} onClick={showFilm}>
          View saved video
        </button>
      )}
    </section>
  );
}

export function Director(props: Props) {
  const { session, project, product } = props;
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
        Opening your scene…
      </p>
    );
  return (
    <div ref={stage} className={d.director}>
      <ol className={d.progress} aria-label="Director progress">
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
              {step}
            </li>
          );
        })}
      </ol>
      {error && (
        <p className={s.error} role="alert">
          {error}{" "}
          <button type="button" onClick={() => void studio.refresh()}>
            Refresh details
          </button>
        </p>
      )}
      {failed && takes[0] === failed && !editing && (
        <p className={s.notice} role="status">
          {failed.statusDetail ||
            "The last render failed. Review your scene before retrying."}
        </p>
      )}
      <div className={s.stage}>
        <section
          className={s.preview + " " + d.board}
          aria-label="Director preview"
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
                aria-label="Director video preview"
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
                    ? "Generated opening frame"
                    : "Original garment"
                }
              />
            )}
            <span className={s.tag}>
              {!active || compare
                ? "Original garment"
                : result
                  ? "Video · " + result.director.seconds + "s"
                  : still.approved
                    ? "Approved preview"
                    : "Opening frame"}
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
                {compare ? "Show result" : "Compare"}
              </button>
            )}
            {pending && (
              <div role="status" className={s.pending}>
                <LoaderCircle size={18} className={s.spin} />
                <span>
                  {pending.statusDetail ||
                    (pending.state === "requires_reconciliation"
                      ? "This job needs provider review. Your request is saved."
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
                  Check status
                </button>
              </div>
            )}
          </div>
          {ready === false && (
            <p role="alert" className={s.error}>
              This take couldn’t load. Reload the page to view the saved result.
            </p>
          )}
          <div className={s.review}>
            <b className={d.productName}>{product.name}</b>
            <Link
              className={s.outline}
              href={studioHref("video", workspace, "", "director")}
            >
              <ImagePlus size={15} />
              New product
            </Link>
          </div>
          {previews.some((p) => p.assetId) && (
            <div className={s.history} role="group" aria-label="Director takes">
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
                      Preview {previews.length - i}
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
                  Video {clips.length - i}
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
            initial={preview?.director || defaultDirectorBrief}
            previous={previews.map((p) => p.director)}
            cancel={still ? () => edit(false) : undefined}
          />
        )}
      </div>
    </div>
  );
}
