"use client";

import Image from "next/image";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useContext, useEffect, useRef, useState, type FormEvent } from "react";
import {
  ArrowRight,
  Camera,
  Clapperboard,
  Mic,
  Layers,
  Film,
  ImagePlus,
  Link2,
  UploadCloud,
  X,
} from "lucide-react";
import {
  studioHref,
  type CreationMode,
  type StudioProject,
  type StudioSession,
} from "@/lib/brands/fashion-studio";
import { defaultBrief, type Asset } from "@/lib/brands/content";
import { saveWorkspace } from "@/lib/brands/merchant-journey";
import { studioRequest } from "@/components/brands/useAdvancedStudioJobs";
import { motions, photos } from "./presets";
import { ProjectShelf } from "./Explore";
import { Shoot } from "./Shoot";
import { FrameContext } from "./StudioShell";
import { StyleSelect, MAX, accept, upload } from "./StyleSelect";
import s from "./studio.module.css";

const Director = dynamic(
  () => import("./Director").then((mod) => mod.Director),
  {
    loading: () => <p role="status">Opening AI Fashion Director…</p>,
  },
);

const Campaign = dynamic(
  () => import("./Campaign").then((module) => module.Campaign),
  {
    loading: () => <p role="status">Opening your campaign…</p>,
  },
);

type Props = {
  session: StudioSession;
  mode: CreationMode;
  project?: StudioProject;
  preset: string;
  source: string;
};

function Intake({ session, mode, preset }: Props) {
  const router = useRouter();
  const [link, setLink] = useState(false);
  const [file, setFile] = useState<File>();
  const [name, setName] = useState("");
  const [url, setUrl] = useState("");
  const [preview, setPreview] = useState("");
  const [rights, confirm] = useState(false);
  const [error, setError] = useState("");
  const [busy, wait] = useState(false);
  const lock = useRef(false);
  const draft = useRef<{ id: string; asset: Asset; productId: string } | null>(
    null,
  );
  const workspace = useRef(session.workspace);
  const video = mode === "video";
  const director = video && /^director(?:-|$)/.test(preset);
  const campaign = mode === "campaign" || mode === "ugc";
  const options = video ? motions : photos;
  const [style, choose] = useState(
    options.find(
      (p) => p.id === (director ? "cinema" : campaign ? "creator" : preset),
    ) || options[0],
  );
  const selectedPreset = director ? preset : style.id;
  const next = studioHref(mode, session.workspace, "", selectedPreset);
  const disabled = busy || !session.canEdit;
  useEffect(
    () => () => {
      if (preview) URL.revokeObjectURL(preview);
    },
    [preview],
  );
  function reset(asLink: boolean) {
    setLink(asLink);
    setPreview("");
    setFile(undefined);
    setName("");
    setUrl("");
    setError("");
    confirm(false);
    draft.current = null;
  }
  function pick(input: File) {
    reset(false);
    if (
      input.size > MAX ||
      !input.size ||
      !accept.split(",").includes(input.type)
    ) {
      setError("Choose a JPG, PNG or WebP image up to 3 MB.");
      return;
    }
    setFile(input);
    setPreview(URL.createObjectURL(input));
    setName(
      input.name
        .replace(/\.[^.]+$/, "")
        .replace(/[_-]+/g, " ")
        .trim()
        .slice(0, 120),
    );
  }
  async function start(e: FormEvent) {
    e.preventDefault();
    if (disabled || !rights || lock.current || (!link && !file)) return;
    lock.current = true;
    wait(true);
    setError("");
    try {
      if (!workspace.current)
        workspace.current = (
          await saveWorkspace({ action: "ensureFirstWorkspace" })
        ).id;
      const id = workspace.current;
      if (!draft.current) {
        const data = link
          ? await studioRequest<{ asset: Asset; productId: string }>(
              "/api/brands/products/import?workspace=" + id,
              {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ url, permission: true }),
              },
            )
          : {
              asset: await upload(id, file!, name.trim(), "product"),
              productId: crypto.randomUUID(),
            };
        draft.current = { ...data, id: crypto.randomUUID() };
      }
      const selected = draft.current;
      const result = await saveWorkspace({
        action: "deskCampaign",
        workspace: id,
        campaign: selected.id,
        product: selected.productId,
        asset: selected.asset.id,
        existingProduct: link,
        name: (name.trim() || selected.asset.name).slice(0, 120),
        brief: {
          ...defaultBrief,
          style: "",
          outputs: ["Product photography", "Video"],
          desk: {
            format: "photography",
            hook: "",
            location: "",
            prompt: "",
            ratio: "4:5",
            duration: 5,
          },
        },
      });
      router.replace(studioHref(mode, id, result.id, selectedPreset));
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : "Unable to open your project. Please try again.",
      );
      lock.current = false;
      wait(false);
    }
  }
  return (
    <>
      <div className={s.stage}>
        <div className={s.example}>
          <Image
            key={style.id}
            src={style.image}
            alt={style.label + " style reference"}
            fill
            loading="eager"
            sizes="(max-width: 760px) 95vw, 45vw"
            style={{ objectPosition: style.focus }}
          />
          <div>
            <span>
              {director
                ? "AI Fashion Director"
                : campaign
                  ? "One product · One project"
                  : "Style reference"}
            </span>
            <h2>
              {director
                ? "Direct your own shoot"
                : mode === "campaign"
                  ? "From photo to ad"
                  : style.label}
            </h2>
          </div>
        </div>
        <div className={s.form}>
          <h2>
            {director
              ? "Start with a garment"
              : video
                ? "Choose a starting frame"
                : "Add your product"}
          </h2>
          <p>
            {director
              ? "Upload a dress or another garment. Choose who wears it, where the shoot takes place and how the camera moves. You’ll approve the opening frame before creating the video."
              : mode === "campaign"
                ? "Upload once. Approve a look, animate it in AI Video or give it a voice in UGC Ads. Open an existing project below to continue."
                : mode === "ugc"
                  ? "Start with an adult creator wearing your product, or turn a garment photo into a creator portrait first. You’ll choose a script and review the price before rendering."
                  : video
                    ? "Use a finished photograph or choose a saved project below."
                    : "Start with a clear photo of one garment. A flat lay or hanger shot works well."}
          </p>
          {session.signedIn && session.canEdit && (
            <form id="studio-upload" onSubmit={start}>
              <div className={s.switch} role="group" aria-label="Image source">
                <button
                  disabled={busy}
                  type="button"
                  aria-pressed={!link}
                  onClick={() => {
                    if (link) reset(false);
                  }}
                >
                  <ImagePlus size={16} />
                  Upload photo
                </button>
                <button
                  disabled={busy}
                  type="button"
                  aria-pressed={link}
                  onClick={() => {
                    if (!link) reset(true);
                  }}
                >
                  <Link2 size={16} />
                  Product URL
                </button>
              </div>
              {link ? (
                <label className={s.field}>
                  Product page URL
                  <input
                    type="url"
                    required
                    maxLength={1000}
                    value={url}
                    disabled={busy}
                    placeholder="https://yourstore.com/products/…"
                    onChange={(e) => {
                      draft.current = null;
                      setUrl(e.target.value);
                      setError("");
                    }}
                  />
                </label>
              ) : file ? (
                <div className={s.uploaded}>
                  <Image
                    src={preview}
                    alt="Product preview"
                    unoptimized
                    width={62}
                    height={77}
                  />
                  <label className={s.field}>
                    Product name
                    <input
                      type="text"
                      required
                      maxLength={120}
                      value={name}
                      disabled={busy}
                      onChange={(e) => setName(e.target.value)}
                    />
                  </label>
                  <button
                    type="button"
                    disabled={busy}
                    aria-label="Remove product"
                    onClick={() => reset(false)}
                  >
                    <X size={19} />
                  </button>
                </div>
              ) : (
                <label
                  className={s.drop}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    const f = e.dataTransfer.files[0];
                    if (f && !disabled) pick(f);
                  }}
                >
                  <UploadCloud size={25} />
                  <b>Choose a photo or drop it here</b>
                  <span>JPG, PNG or WebP · Up to 3 MB</span>
                  <input
                    type="file"
                    aria-label="Upload product photo"
                    accept={accept}
                    disabled={busy}
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) pick(f);
                      e.target.value = "";
                    }}
                  />
                </label>
              )}
            </form>
          )}
          {!campaign && !director && (
            <StyleSelect
              mode={video ? "video" : "photo"}
              selected={style.id}
              disabled={busy}
              onChange={(id) => choose(options.find((p) => p.id === id)!)}
            />
          )}
          {session.signedIn
            ? session.canEdit && (
                <>
                  <label className={s.permission}>
                    <input
                      type="checkbox"
                      checked={rights}
                      disabled={busy}
                      onChange={(e) => confirm(e.target.checked)}
                    />
                    I have permission to use this{" "}
                    {link ? "store page and its images" : "image"} commercially.
                  </label>
                  {error && (
                    <p role="alert" className={s.error}>
                      {error}
                    </p>
                  )}
                  <button
                    className={s.primary}
                    form="studio-upload"
                    type="submit"
                    disabled={
                      disabled ||
                      !rights ||
                      (link ? !url.trim() : !file || !name.trim())
                    }
                  >
                    {busy
                      ? "Saving project…"
                      : director
                        ? "Set up your scene"
                        : mode === "campaign"
                          ? "Create campaign"
                          : mode === "ugc"
                            ? "Continue to UGC Ads"
                            : "Continue to studio"}{" "}
                    <ArrowRight size={16} />
                  </button>
                  <small>Review the settings and cost before generation.</small>
                </>
              )
            : !session.unavailable && (
                <>
                  <Link
                    className={s.primary}
                    href={"/login?next=" + encodeURIComponent(next)}
                  >
                    Log in to add your photo <ArrowRight size={16} />
                  </Link>
                  <small>
                    New to WearBrief?{" "}
                    <Link href={"/signup?next=" + encodeURIComponent(next)}>
                      Create an account
                    </Link>
                  </small>
                </>
              )}
        </div>
      </div>
      {session.projects.length > 0 && (
        <ProjectShelf session={session} mode={mode} preset={selectedPreset} />
      )}
    </>
  );
}

export function Create(props: Props) {
  const { session, mode, project } = props;
  const director = mode === "video" && /^director(?:-|$)/.test(props.preset);
  const { frame, chooseFrame } = useContext(FrameContext)!;
  const link = (target: CreationMode) =>
    studioHref(target, session.workspace, project?.id, "", frame);
  return (
    <>
      <div className={s.heading}>
        <h1 className={s.headline}>
          {project
            ? project.name
            : mode === "campaign"
              ? "Create campaign"
              : mode === "ugc"
                ? "UGC Ads"
                : mode === "photo"
                  ? "AI Photography"
                  : "AI Video"}
        </h1>
        <nav className={s.tabs} aria-label="Creation mode">
          <Link
            href={link("campaign")}
            aria-current={mode === "campaign" ? "page" : undefined}
          >
            <Layers size={16} />
            Campaign
          </Link>
          <Link
            href={link("photo")}
            aria-current={mode === "photo" ? "page" : undefined}
          >
            <Camera size={16} />
            Photo
          </Link>
          <Link
            href={
              director || (!frame && mode !== "video")
                ? studioHref(
                    "video",
                    session.workspace,
                    project?.id,
                    "director",
                    frame,
                  )
                : link("video")
            }
            aria-current={mode === "video" ? "page" : undefined}
          >
            <Clapperboard size={16} />
            Video
          </Link>
          <Link
            href={link("ugc")}
            aria-current={mode === "ugc" ? "page" : undefined}
          >
            <Mic size={16} />
            UGC Ads
          </Link>
        </nav>
      </div>
      {mode === "video" && (
        <nav className={s.videoModes} aria-label="Video workflow">
          <Link
            href={studioHref(
              "video",
              session.workspace,
              project?.id,
              "director",
              frame,
            )}
            aria-current={director ? "page" : undefined}
          >
            <Clapperboard size={16} />
            AI Fashion Director
          </Link>
          <Link
            href={link("video")}
            aria-current={!director ? "page" : undefined}
          >
            <Film size={16} />
            Animate a photo
          </Link>
        </nav>
      )}
      {project ? (
        project.product?.asset_id ? (
          director ? (
            <Director
              preset={props.preset}
              key={project.id}
              session={session}
              project={project}
              product={{
                ...project.product,
                asset_id: project.product.asset_id,
              }}
              chooseFrame={chooseFrame}
            />
          ) : mode === "campaign" || mode === "ugc" ? (
            <Campaign
              session={session}
              mode={mode}
              project={project}
              product={{
                ...project.product,
                asset_id: project.product.asset_id,
              }}
              source={frame}
              chooseFrame={chooseFrame}
            />
          ) : (
            <Shoot
              {...props}
              mode={mode}
              chooseFrame={chooseFrame}
              project={project}
              product={{
                ...project.product,
                asset_id: project.product.asset_id,
              }}
            />
          )
        ) : (
          <p className={s.notice}>
            This project has no product photo.{" "}
            <Link href={studioHref(mode, session.workspace)}>
              Start a new project
            </Link>
          </p>
        )
      ) : (
        <Intake {...props} />
      )}
    </>
  );
}
