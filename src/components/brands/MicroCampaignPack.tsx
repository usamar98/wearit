"use client";

import Link from "next/link";
import Image from "next/image";
import { Check, Download, Film, ImageIcon, Layers } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import {
  assetUrl, carouselDesign, designFromPhoto, firstDesign,
  type Asset, type Brief, type Kit, type Product,
} from "@/lib/brands/content";
import { saveWorkspace, workspaceHref } from "@/lib/brands/merchant-journey";
import type { MicroPackStatus } from "@/lib/brands/micro-pack";
import { studioRequest } from "./useAdvancedStudioJobs";
import { useMicroGeneration } from "./useMicroGeneration";
import styles from "./micro-pack.module.css";

type PackProps = {
  workspace: string;
  campaign: string;
  product: Product;
  photo: Asset;
  kit: Kit;
  brief: Brief;
  canExport: boolean;
  canEdit?: boolean;
};

const currency = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 4 });

function ApprovedLook({ workspace, photo, product }: Pick<PackProps, "workspace" | "photo" | "product">) {
  return <figure className={styles.look}><Image unoptimized width={88} height={110}
    src={assetUrl(workspace, photo.id)} alt={product.name + " approved on-model photograph"} />
    <figcaption><strong>Approved look</strong><span>{product.name}</span></figcaption></figure>;
}

export default function MicroCampaignPack(props: PackProps) {
  if (!props.canExport) return (
    <section aria-label="Your ad pack" className={styles.pack}>
      <h2>Your ad pack</h2>
      <ApprovedLook {...props} />
      {props.canEdit === false ? <p>A workspace editor can prepare and download this campaign.</p> : <>
        <p>An active business membership with campaign exports includes the image ad, carousel and video download.</p>
        <Link className={styles.primary} href={workspaceHref("billing", props.workspace)}>View pricing</Link>
      </>}
    </section>
  );
  return <PackContents {...props} />;
}

function PackContents({ workspace, campaign, product, photo, kit, brief }: PackProps) {
  const { history, job, loading, busy, error: jobError, submit, refresh, review } =
    useMicroGeneration(workspace, campaign, "video-standard", photo.id);
  const [status, setStatus] = useState<MicroPackStatus | null>(null);
  const [permission, setPermission] = useState(false);
  const [working, setWorking] = useState<"prepare" | "download" | "reload" | null>(null);
  const [error, setError] = useState("");
  const [downloaded, setDownloaded] = useState(false);
  const locked = useRef(false);
  const statusUrl = "/api/brands/campaign-package?" + new URLSearchParams({ workspace, campaign, photo: photo.id, pack: "status" });
  async function readStatus() {
    const result = await studioRequest<MicroPackStatus>(statusUrl);
    setStatus(result);
    return result;
  }
  useEffect(() => {
    const controller = new AbortController();
    studioRequest<MicroPackStatus>(statusUrl, { signal: controller.signal }).then(result => {
      if (!controller.signal.aborted) setStatus(result);
    }).catch((cause: Error) => {
      if (!controller.signal.aborted) setError(cause.message);
    });
    return () => controller.abort();
  }, [statusUrl]);

  const quote = history.quotes.find(item => item.key === "video-standard");
  const charge = history.complimentary ? 0 : quote?.credits;
  const enoughCredits = charge != null && (charge === 0 || history.generationCredits === undefined || history.generationCredits >= charge);
  const clip = status?.video || (job?.state === "completed" ? job.assetId : null);
  const inReview = !status?.video && job?.review?.status === "open";
  const needVideo = !clip && (!job || job.state === "failed" || job.state === "completed");
  const designsReady = Boolean(status?.designs.every(item => item.ready));
  const full = Boolean(status?.designs.some(item => !item.ready && !item.variant));
  const pending = !clip && (job?.state === "queued" || job?.state === "processing");
  const reconciliation = !clip && job?.state === "requires_reconciliation";
  const needsPreparation = !designsReady || needVideo;
  const canPrepare = status && needsPreparation && !full && !loading && !busy && !working &&
    (!needVideo || (permission && quote?.enabled && quote.credits && enoughCredits));

  async function run(kind: NonNullable<typeof working>, fn: () => Promise<void>) {
    if (locked.current) return;
    locked.current = true;
    setWorking(kind);
    setError("");
    try { await fn(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "The pack could not be prepared. Please try again."); }
    finally { locked.current = false; setWorking(null); }
  }

  async function prepare() {
    if (!canPrepare) return;
    await run("prepare", async () => {
      const current = await readStatus();
      let primaryRevision = current.primaryRevision;
      for (const kind of ["image", "carousel"] as const) {
        const slot = current.designs.find(item => item.kind === kind);
        if (slot?.ready) continue;
        if (!slot?.variant) throw new Error("All design slots in this campaign are in use. Start a new campaign to create a separate ad pack.");
        const base = designFromPhoto(firstDesign(kit, product, {
          ...brief, format: kind === "image" ? "Portrait feed" : "Square feed",
        }), photo.id);
        const design = kind === "image" ? base : carouselDesign(base, product);
        const saved = await saveWorkspace({
          action: "design", workspace, id: campaign, approved: true, design,
          revision: slot.variant === 1 ? primaryRevision : 0,
          ...(slot.variant > 1 && { variant: slot.variant, label: kind === "image" ? "Ad pack image" : "Ad pack carousel" }),
        });
        if (slot.variant === 1) primaryRevision = saved.revision;
      }
      const savedPack = await readStatus();
      if (!savedPack.designs.every(item => item.ready))
        throw new Error("A saved design changed. Refresh the pack and try again.");
      if (!savedPack.video && needVideo && permission && quote?.enabled && quote.credits && enoughCredits) {
        const submitted = await submit({
          workspaceId: workspace, productId: product.id, campaignId: campaign, sourceAssetId: photo.id,
          model: "video-standard", motion: "Fashion editorial movement",
          rightsConfirmed: true, confirmVideo: true, confirmPremium: quote.premium,
          confirmCredits: quote.credits, confirmUsd: quote.estimatedUsd,
        });
        if (submitted) setPermission(false);
      }
    });
  }

  async function download() {
    if (!clip || !designsReady || inReview) return;
    await run("download", async () => {
      if (!status?.video && job && !job.approved && !(await review(job, { action: "approve" }))) return;
      const { downloadCampaignPackage } = await import("@/lib/brands/download-campaign-package");
      await downloadCampaignPackage(workspace, campaign, { photo: photo.id, video: clip });
      setDownloaded(true);
    });
  }

  const outputs = [
    { title: "Image ad", detail: "Feed image · PNG", icon: ImageIcon, ready: status?.designs.some(item => item.kind === "image" && item.ready) },
    { title: "Carousel", detail: "Swipeable slides · PNG", icon: Layers, ready: status?.designs.some(item => item.kind === "carousel" && item.ready) },
    { title: "Short video", detail: "Motion from your look · MP4", icon: Film, ready: Boolean(clip) },
  ];
  return (
    <section aria-label="Your ad pack" className={styles.pack}>
      <header><h2>Your ad pack</h2><p>Use this approved look across all three formats, then download the files together.</p></header>
      <ApprovedLook workspace={workspace} photo={photo} product={product} />
      <ul className={styles.outputs}>
        {outputs.map(({ title, detail, icon: Icon, ready }) => (
          <li key={title}><Icon aria-hidden="true" size={20} /><div><strong>{title}</strong><small>{detail}</small></div>
            {ready && <span className={styles.check} aria-label="Ready"><Check aria-hidden="true" size={15} /></span>}</li>
        ))}
      </ul>
      {clip && <video key={clip} className={styles.preview} controls playsInline preload="metadata"
        aria-label="Campaign video preview" src={assetUrl(workspace, clip)} />}
      {needVideo && !loading && quote && <div className={styles.confirm}>
        <p><strong>Five-second video</strong> · {history.complimentary ? "Complimentary generation" :
          `${charge ?? "—"} generation ${charge === 1 ? "credit" : "credits"}`} · Estimated provider cost {currency.format(quote.estimatedUsd)}</p>
        {!quote.enabled && <p role="status">{quote.reason || "Video generation is unavailable for this workspace."}</p>}
        {quote.enabled && !enoughCredits && <p role="status">Your workspace needs more generation credits to prepare this video.</p>}
        {(quote.billingRequired || (quote.enabled && !enoughCredits)) && <Link href={workspaceHref("billing", workspace)}>View billing</Link>}
        {quote.enabled && enoughCredits && <label><input type="checkbox" checked={permission}
          onChange={e => setPermission(e.target.checked)} /> I have permission to use this look in the campaign video</label>}
      </div>}
      <div className={styles.actions}>
        {needsPreparation && <button type="button" className={styles.primary} disabled={!canPrepare} onClick={prepare}>
          {working === "prepare" ? "Preparing ad pack…" : "Prepare ad pack"}
        </button>}
        {pending && <button type="button" className={styles.secondary} disabled={busy || Boolean(working)}
          onClick={() => { void refresh(job.id); }}>Check video status</button>}
        {clip && designsReady && <button type="button" className={styles.primary} disabled={inReview || busy || Boolean(working)}
          onClick={download}><Download size={16} aria-hidden="true" /> {working === "download" ? "Building ZIP…" : "Download ad pack"}</button>}
        {inReview && job?.review && <button type="button" className={styles.secondary} disabled={busy || Boolean(working)}
          onClick={() => { void review(job, { action: "resolve", reviewId: job.review?.id }); }}>Mark video issue resolved</button>}
        {(error || jobError || reconciliation || (needVideo && !loading && !quote?.enabled && !quote?.billingRequired)) &&
          <button type="button" className={styles.secondary} disabled={busy || Boolean(working)}
            onClick={() => { void run("reload", async () => { await Promise.all([readStatus(), refresh(pending || reconciliation ? job?.id : undefined)]); }); }}>Refresh pack</button>}
      </div>
      <div className={styles.feedback} aria-live="polite">
        {(!status || loading) && !error && !jobError && <p>Checking saved campaign files…</p>}
        {needVideo && !loading && !quote && !jobError && <p>The workspace video estimate could not be loaded.</p>}
        {full && <p>This campaign has reached its saved design limit. Start a new campaign to keep its existing designs.</p>}
        {pending && <p>Your video is being generated. You can return to this campaign to download it.</p>}
        {reconciliation && <p>Your video request is being checked with the provider. Its progress is saved.</p>}
        {!clip && job?.state === "failed" && <p>{job.statusDetail || "Video generation failed."} Your saved designs are ready for another attempt.</p>}
        {inReview && <p>Review the reported {job?.review?.category.toLowerCase()} issue before exporting. {job?.review?.note}</p>}
        {clip && !inReview && !status?.video && !job?.approved && <p>Preview the video above. Downloading approves this video for your campaign.</p>}
        {downloaded && <p>Your campaign ZIP is ready in your downloads.</p>}
        {(error || jobError) && <p role="alert">{error || jobError}</p>}
      </div>
    </section>
  );
}
