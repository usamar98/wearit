"use client";

import Image from "next/image";
import Link from "./WorkspaceNavLink";
import { assetUrl, type Asset } from "@/lib/brands/content";
import { workspaceHref } from "@/lib/brands/merchant-journey";
import { reviewCategories, type PublicJob } from "@/lib/brands/fal-contract";
import type { AdvancedTool } from "@/lib/brands/advanced-tools";
import type { useAdvancedStudioJobs } from "./useAdvancedStudioJobs";
import { PhotoCampaignActions } from "./PhotoCampaignActions";
import base from "./GenerationStudio.module.css";
import styles from "./advanced-studio.module.css";

const status: Record<string, string> = {
  queued: "Queued", processing: "Generating", completed: "Complete",
  failed: "Failed", requires_reconciliation: "Under review",
};
function Picture({ asset, workspace }: { asset: Pick<Asset, "name" | "kind" | "id">; workspace: string }) {
  const src = assetUrl(workspace, asset.id);
  return asset.kind === "video"
    ? <video src={src} controls playsInline preload="metadata" aria-label={asset.name} />
    : <Image src={src} unoptimized width={600} height={750} alt={asset.name} />;
}

export function AdvancedStudioResults({ workspace, tool, studio, sources, assets, canEdit }: {
  workspace: string; tool: AdvancedTool; studio: ReturnType<typeof useAdvancedStudioJobs>; sources: Asset[]; assets: Asset[]; canEdit: boolean;
}) {
  const { selected: job, busy } = studio;
  const output = job?.assetId;
  const approved = job?.approved ?? assets.some(asset => asset.id === output && asset.approved);
  const source = assets.find(asset => asset.id === job?.sourceId);
  const pictures = job ? (source ? [source] : []) : sources;
  const campaign = job?.campaignId;
  const showReview = !!output && !!job;
  const check = (action: string, extra: object = {}) => job && studio.review(job, { action, ...extra });
  const showStatus = job && ["queued", "processing", "requires_reconciliation"].includes(job.state);

  return (
    <section className={base.panel} aria-label="Studio output">
      <h2>{job ? "Review result" : "Preview"}</h2>
      {job && <p role="status" className={styles.helper}>{job.title} · {status[job.state] ?? job.state}
        {job.statusDetail ? " · " + job.statusDetail : ""}</p>}
      {tool.key === "talking-ad" && job?.script && <div className={styles.submittedScript}>
        <h3>Submitted script</h3><p>{job.script}</p>
      </div>}
      <div className={base.comparison}>
        {pictures.map(pic => <figure key={pic.id}><Picture asset={pic} workspace={workspace} /><figcaption>{pic.name}</figcaption></figure>)}
        {output && <figure>
          <Picture asset={{ id: output, name: tool.label + " result", kind: job.video ? "video" : "image" }} workspace={workspace} />
          <figcaption>{approved ? "Approved output" : "Awaiting your approval"}</figcaption>
        </figure>}
      </div>
      {!job && !pictures.length && <p className={styles.helper}>{tool.key === "brand-model"
        ? "Your generated portrait will appear here for review." : "Choose your source to preview it here."}</p>}
      {showReview && (
        <div className={styles.resultControls}>
          {approved ? (
            <>
              <a className={base.primary} href={assetUrl(workspace, output) + "&download=1"}>Download {job.video ? "video" : tool.key==="background-remove" ? "transparent PNG" : "photo"}</a>
              {tool.key === "brand-model" && <Link className={styles.outline} href={workspaceHref("studio/photography", workspace, { model: output })}>Use in photography</Link>}
              {canEdit && !job.video && tool.key !== "brand-model" && <PhotoCampaignActions workspace={workspace} photo={output} campaign={campaign} />}
              {campaign && <Link className={styles.outline} href={workspaceHref("campaigns", workspace, { campaign })}>Open campaign package</Link>}
            </>
          ) : canEdit && (
            <>
              <p>{tool.key === "talking-ad" ? "Play the ad with sound. Check the spoken words, lip movement and garment before approval."
                : tool.key === "brand-model" ? "Review the portrait before using this model in a shoot."
                : "Compare the output with your source before approval."}</p>
              <button className={base.primary} disabled={busy} onClick={() =>
                job.review?.status === "open" ? check("resolve", { reviewId: job.review.id }) : check("approve")}>
                {job.review?.status === "open" ? "Resolve issue and approve" : tool.key === "brand-model" ? "Approve model" : "Approve for publication"}
              </button>
            </>
          )}
          {job.review && <p role="status">{job.review.category} · {job.review.status}{job.review.note && " · " + job.review.note}</p>}
          {canEdit && tool.key !== "brand-model" && job.review?.status !== "open" && (
            <details className={styles.upload}>
              <summary>Report a garment issue</summary>
              <form onSubmit={e => {
                e.preventDefault();
                const data = new FormData(e.currentTarget);
                void check("flag", { category: data.get("category"), note: data.get("note") });
              }}>
                <label>Detail to review<select name="category">{reviewCategories.map(c => <option key={c}>{c}</option>)}</select></label>
                <label>Review note<textarea name="note" rows={2} maxLength={500} /></label>
                <button className={styles.outline} disabled={busy}>Save report</button>
              </form>
            </details>
          )}
        </div>
      )}
      {showStatus && <button type="button" className={styles.outline} disabled={busy} onClick={() => studio.refresh(job.id)}>Check status</button>}
      <div className={base.history}>
        <h3>Generation history</h3>
        {studio.history.jobs.length ? <ul>{studio.history.jobs.map((entry: PublicJob) => (
          <li key={entry.id}><button type="button" aria-pressed={entry.id === job?.id} onClick={() => studio.selectJob(entry.id)}>
            <strong>{entry.title}</strong><span>{status[entry.state] ?? entry.state} · {new Date(entry.createdAt).toLocaleDateString()}</span>
          </button></li>
        ))}</ul> : <p className={styles.helper}>{studio.loading ? "Loading history…" : "Your submitted jobs will appear here."}</p>}
        <button type="button" className={styles.outline} disabled={busy} onClick={() => studio.refresh()}>Refresh history</button>
      </div>
    </section>
  );
}
