import Image from "next/image";
import { ArrowRight, Check } from "lucide-react";
import type { ReactNode } from "react";
import { assetUrl, isCampaignPhoto, type Campaign } from "@/lib/brands/content";
import type { CampaignPackage } from "@/lib/brands/campaign-package";
import { campaignPackageSetupMessage } from "@/lib/brands/campaign-package-server";
import { workspaceHref } from "@/lib/brands/merchant-journey";
import CampaignPackageButton from "./CampaignPackageButton";
import { CampaignPhotoPicker } from "./CampaignPhotoPicker";
import Link from "./WorkspaceNavLink";
import styles from "./workspace-overview.module.css";

export type DashboardCampaign = Pick<Campaign, "id" | "name" | "revision" | "approved"> & {
  product?: { id: string; name: string; asset_id: string | null } | null;
};

function Step({ number, title, detail, done, current, children }: {
  number: number; title: string; detail: string; done?: boolean; current?: boolean; children?: ReactNode;
}) {
  return <li className={styles.step} aria-current={current ? "step" : undefined}>
    <span className={styles.stepNumber} aria-label={done ? `Step ${number} complete` : `Step ${number}`}>
      {done ? <Check size={15} aria-hidden="true" /> : number}
    </span>
    <div className={styles.stepLabel}><h3>{title}</h3><p>{detail}</p></div>
    {children && <div className={styles.stepAction}>{children}</div>}
  </li>;
}

export default function CampaignWorkflow({ workspace, campaign, record, canEdit, canExport, setup }: {
  workspace: string; campaign?: DashboardCampaign; record: CampaignPackage | null;
  canEdit: boolean; canExport: boolean; setup: ReactNode;
}) {
  const product = campaign?.product;
  const photos = product && campaign ? record?.assets.filter(asset => isCampaignPhoto(asset, product, campaign.id)) || [] : [];
  const source = photos.find(photo => photo.id === record?.brief.sourceAssetId);
  const studio = (path: string, sourceId?: string) => workspaceHref("studio/" + path, workspace, {
    ...(campaign ? { campaign: campaign.id } : {}), ...(sourceId ? { source: sourceId } : {}),
  });
  const outputs = [
    { label: "Image ad", path: "image-ads", kind: "image", count: record?.designs.filter(item => item.kind === "image" && item.approved).length || 0 },
    { label: "Carousel", path: "carousel-ads", kind: "carousel", count: record?.designs.filter(item => item.kind === "carousel" && item.approved).length || 0 },
    { label: "Video", path: "video-ads", kind: "video", count: record?.assets.filter(asset => asset.kind === "video" && asset.approved).length || 0 },
  ];
  const hasOutput = outputs.some(output => output.count > 0);
  const hasDownload = record && (record.planner?.approvedAt || record.assets.some(asset => asset.approved) || hasOutput);
  const current = !product?.asset_id && !source ? 1 : !source ? 2 : !hasOutput ? 3 : 4;
  return <section className={styles.workflow} aria-labelledby="campaign-workflow">
    <header className={styles.workflowHeader}>
      <div><h2 id="campaign-workflow">Campaign workflow</h2>
        <p>{campaign ? campaign.name : "Start with a product. Finish with a campaign you can download."}</p></div>
      {campaign && <Link href={workspaceHref("campaigns", workspace, { campaign: campaign.id })}>Open campaign <ArrowRight size={15} aria-hidden="true" /></Link>}
    </header>
    <ol className={styles.steps}>
      <Step number={1} title="Upload a product" current={current === 1} done={Boolean(product?.asset_id)}
        detail={product?.name || (canEdit ? "Add your garment photo and product name." : "A workspace editor can add the first product.")}>
        {product?.asset_id ? <Image className={styles.sourceThumb} unoptimized src={assetUrl(workspace, product.asset_id)}
          width={50} height={50} alt={product.name} /> : campaign && product && canEdit ?
            <Link href={workspaceHref("products", workspace, { campaign: campaign.id, continue: "campaign" })}>
              Add product photo <ArrowRight size={14} aria-hidden="true" />
            </Link> : setup ? <a href="#first-product">Upload product <ArrowRight size={14} aria-hidden="true" /></a> : null}
      </Step>
      <Step number={2} title="Approve one photo" current={current === 2} done={Boolean(source)}
        detail={source ? `Campaign photo · ${source.name}` : "Choose your original upload or generate an on-model photo."}>
        {campaign && canEdit && <>
          {photos.length > 0 && <CampaignPhotoPicker key={campaign.id} workspace={workspace} campaign={campaign.id}
            photos={photos.map(({ id, name }) => ({ id, name }))} selected={source?.id} />}
          <Link href={studio("photography")}>Open photography <ArrowRight size={14} aria-hidden="true" /></Link>
        </>}
      </Step>
      <Step number={3} title="Create your ads" current={current === 3} done={hasOutput}
        detail="Use the same approved photo for an image ad, a carousel, a video, or all three.">
        <div className={styles.formats}>{outputs.map(output => (
          source && canEdit ? <Link key={output.path} href={studio(output.path,
            record?.designs.some(design => design.kind === output.kind && (design.variant ?? 1) === 1) ? undefined : source.id)}>
            {output.label}{output.count > 0 && <small>{output.count} approved</small>} <ArrowRight size={13} aria-hidden="true" />
          </Link> : <span key={output.path}>{output.label}{output.count > 0 && <small>{output.count} approved</small>}</span>
        ))}</div>
      </Step>
      <Step number={4} title="Download the campaign" current={current === 4}
        detail={campaign && !record ? campaignPackageSetupMessage : "Get the approved photos, ads, carousel slides, videos and copy together in one ZIP."}>
        {campaign && canEdit && hasDownload && (canExport ?
          <CampaignPackageButton key={campaign.id} workspace={workspace} campaign={campaign.id} revision={campaign.revision} /> :
          <Link href={workspaceHref("billing", workspace)}>See plans with ZIP export <ArrowRight size={14} aria-hidden="true" /></Link>)}
      </Step>
    </ol>
  </section>;
}
