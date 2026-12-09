import Image from "next/image";
import { ArrowRight, ArrowUpRight, Check, ChevronDown, Clapperboard, FileImage, FolderOpen, Image as ImageIcon, Layers3, Link2, NotebookPen, Radar, TrendingUp, Upload } from "lucide-react";
import { Suspense, type ReactNode } from "react";
import { assetUrl, type Asset, type Kit } from "@/lib/brands/content";
import type { CampaignPackage } from "@/lib/brands/campaign-package";
import { workspaceHref } from "@/lib/brands/merchant-journey";
import Link from "./WorkspaceNavLink";
import CampaignWorkflow, { type DashboardCampaign } from "./CampaignWorkflow";
import WorkspaceToolGallery from "./WorkspaceToolGallery";
import styles from "./workspace-overview.module.css";

type Props = {
  workspace: string;
  canEdit: boolean;
  campaigns: DashboardCampaign[];
  activeCampaignId?: string;
  workflowFirst: boolean;
  record: CampaignPackage | null;
  canExport: boolean;
  assets: Asset[];
  examples: Asset[];
  jobs: Promise<{ id: string; operation: string; state: string; created_at: string }[] | null>;
  references: { id: string; ad: { advertiser?: string } | null }[];
  wallet: { complimentary: boolean; generation: number; research: number };
  kit: Kit;
  products: number;
  saved: number;
  setup: ReactNode;
};

const planningTools = [
  { path: "intelligence/demand", name: "Fashion Demand Radar", detail: "Find search demand by market", icon: TrendingUp },
  { path: "intelligence/ads", name: "AdRadar", detail: "Research ads from other brands", icon: Radar },
  { path: "campaigns/planner", name: "Campaign Planner", detail: "Turn research into a brief", icon: NotebookPen },
];

function SectionHead({ title, href, action }: { title: string; href: string; action: string }) {
  return <div className={styles.sectionHead}><h2>{title}</h2><Link href={href}>{action}<ArrowRight size={14} aria-hidden="true" /></Link></div>;
}

function readable(value: string) {
  const label = value.replace(/[._-]+/g, " ");
  return label.charAt(0).toUpperCase() + label.slice(1);
}

async function WorkspaceHistory({ result }: { result: Props["jobs"] }) {
  const jobs = await result;
  return <details className={styles.history}><summary>Generation and research history <ChevronDown aria-hidden="true" size={16} /></summary>
    {jobs === null ? <p>Activity history is temporarily unavailable.</p> :
      jobs.length ? <ul>{jobs.map(job => <li key={job.id}><strong>{readable(job.operation)}</strong><span>{readable(job.state)}</span><time dateTime={job.created_at}>{job.created_at.slice(0, 10)}</time></li>)}</ul>
      : <p>Your first generation or AdRadar search will appear here.</p>}
  </details>;
}

export default function WorkspaceOverview({ workspace, canEdit, campaigns, activeCampaignId, workflowFirst, record, canExport, assets, examples, jobs, references, wallet, kit, products, saved, setup }: Props) {
  const href = (path: string) => workspaceHref(path, workspace);
  const campaignOpen = workflowFirst && Boolean(activeCampaignId);
  const profile = [kit.name, kit.businessType, kit.website, kit.voice, kit.audience, kit.logo_id, kit.platforms.length];
  const filled = profile.filter(Boolean).length;
  const balances = [
    { label: "Products", value: products, href: href("products") },
    { label: "Saved ads", value: saved, href: href("intelligence/saved") },
    ...(wallet.complimentary ? [{ label: "Admin testing", value: "Complimentary", href: href("billing") }] : [
      { label: "Generation credits", value: wallet.generation, href: href("billing") },
      { label: "Research credits", value: wallet.research, href: href("billing") },
    ]),
  ];

  const recentCampaigns = (
      <section className={styles.campaigns} id="campaign-desk" tabIndex={-1} aria-label="Recent campaigns">
        <SectionHead title="Recent campaigns" action="View all" href={href("campaigns")} />
        {campaigns.length ? <ul className={styles.campaignList}>
          {campaigns.slice(0, 3).map(campaign => (
            <li key={campaign.id}>
              <Link className={styles.campaign} aria-label={campaign.name} href={workspaceHref("dashboard", workspace, { campaign: campaign.id })}>
                <span className={styles.thumb}>
                  {campaign.product?.asset_id
                    ? <Image unoptimized src={assetUrl(workspace, campaign.product.asset_id)} alt="" width={48} height={54} />
                    : <Layers3 aria-hidden="true" size={21} />}
                </span>
                <span className={styles.workName}><strong>{campaign.name}</strong><small>{campaign.product?.name || "Campaign"}</small></span>
                <span className={styles.status}>{campaign.approved && <Check size={12} aria-hidden="true" />}{campaign.approved ? "Approved" : "Draft"}</span>
                <span className={styles.resume}>Open <ArrowRight size={14} aria-hidden="true" /></span>
              </Link>
            </li>
          ))}
        </ul> : <div className={styles.emptyCampaign}>
          <span className={styles.emptyIcon}><FolderOpen size={22} aria-hidden="true" /></span>
          <div><strong>No campaigns yet</strong>
            <p>{canEdit ? "Start with a product photo or plan your first shoot." : "Your team's campaigns will appear here."}</p>
            {canEdit && (setup ? <a href="#first-product">Add your first product <ArrowRight size={14} aria-hidden="true" /></a>
              : <Link href={href("campaigns/planner")}>Plan a campaign <ArrowRight size={14} aria-hidden="true" /></Link>)}
          </div>
        </div>}
      </section>
  );

  return <div className={styles.overview}>
    {!campaignOpen && canEdit && <section className={styles.launch} aria-labelledby="start-from-product">
      <div className={styles.launchCopy}>
        <h2 id="start-from-product">Start with <em>your product.</em></h2>
        <p>Bring in a garment from your store or upload a photo. Approve the look, then turn it into a campaign.</p>
        <div className={styles.launchActions}>
          <Link href={workspaceHref("dashboard", workspace, { new: "1", entry: "url", format: "image" })}><Link2 size={16} aria-hidden="true" />Import product URL</Link>
          <Link href={workspaceHref("dashboard", workspace, { new: "1", entry: "upload", format: "image" })}><Upload size={16} aria-hidden="true" />Upload product</Link>
        </div>
      </div>
      <figure className={styles.launchArt}>
        <Image unoptimized src="/home-studio/ivory-blazer-model.webp" alt="Studio sample of the belted ivory blazer on a model" fill sizes="(max-width: 640px) 100vw, 34vw" />
        <span className={styles.launchOriginal}><Image unoptimized src="/home-studio/ivory-blazer-upload.webp" alt="Original blazer on its hanger" fill sizes="90px" /></span>
      </figure>
    </section>}
    {!campaignOpen && <WorkspaceToolGallery workspace={workspace} campaign={activeCampaignId} assets={examples} canEdit={canEdit} />}
    {!workflowFirst && recentCampaigns}
    <CampaignWorkflow workspace={workspace} campaign={campaigns.find(item => item.id === activeCampaignId)}
      record={record} canEdit={canEdit} canExport={canExport} setup={setup} />
    {setup && <div id="first-product" className={styles.setup} tabIndex={-1}>{setup}
      {products > 0 && <Link href={href("campaigns")}>Choose an existing product instead <ArrowRight size={14} aria-hidden="true" /></Link>}
    </div>}
    {workflowFirst && recentCampaigns}
    {campaignOpen && <WorkspaceToolGallery workspace={workspace} campaign={activeCampaignId} assets={examples} canEdit={canEdit} />}
    <section className={styles.research} aria-labelledby="research-tools">
      <h2 id="research-tools">Research &amp; planning</h2>
      <div className={styles.toolRow}>{planningTools.map(({ path, name, detail, icon: Icon }) => (
        <Link key={path} href={workspaceHref(path, workspace, activeCampaignId ? { campaign: activeCampaignId } : {})} className={styles.researchLink}>
          <span className={styles.toolIcon}><Icon aria-hidden="true" size={19} strokeWidth={1.65} /></span>
          <span><strong>{name}</strong><small>{detail}</small></span>
          <ArrowUpRight size={15} aria-hidden="true" />
        </Link>
      ))}</div>
    </section>

    <section className={styles.library} aria-label="Brand resources">
      <section className={styles.panel}>
        <SectionHead title="Brand profile" action={canEdit ? "Edit details" : "View details"} href={href("brand-kit")} />
        <div className={styles.profile}>
          <div className={styles.kitPreview}>
            <span style={{ background: kit.primary }} title={"Primary color " + kit.primary} />
            <span style={{ background: kit.secondary }} title={"Secondary color " + kit.secondary} />
            <small>{kit.font}</small>
          </div>
          <p>{filled} of {profile.length} details saved{kit.businessType ? " · " + kit.businessType : ""}.</p>
          <progress value={filled} max={profile.length} aria-label="Brand profile completion" />
        </div>
      </section>
      <section className={styles.panel}>
        <SectionHead title="Recent assets" href={href("assets")} action="Open library" />
        {assets.length ? <ul className={styles.rows}>{assets.slice(0, 3).map(asset => {
          const Icon = asset.kind === "video" ? Clapperboard : ImageIcon;
          return <li key={asset.id}><Link href={href("assets") + "#asset-" + asset.id}><Icon size={16} aria-hidden="true" />
            <strong>{asset.name}</strong><small>{asset.approved ? "Approved" : "In review"}</small></Link></li>;
        })}</ul> : <div className={styles.empty}><FileImage size={18} aria-hidden="true" /><p>Your saved garment photos, videos and logos appear here.</p></div>}
      </section>
      <section className={styles.panel}>
        <SectionHead title="Saved advertisements" href={href("intelligence/saved")} action="View saved" />
        {references.length ? <ul className={styles.rows}>{references.map(reference => (
          <li key={reference.id}><Link href={href("intelligence/saved")}><Radar size={16} aria-hidden="true" /><strong>{reference.ad?.advertiser || "Saved reference"}</strong></Link></li>
        ))}</ul> : <div className={styles.empty}><Radar size={18} aria-hidden="true" /><p>Save an ad in AdRadar to keep it with your research.</p></div>}
      </section>
    </section>

    <section className={styles.usage} aria-label="Workspace totals">
      {balances.map(item => <Link key={item.label} href={item.href}><strong>{item.value}</strong><span>{item.label}</span></Link>)}
    </section>
    <Suspense fallback={<p role="status">Loading workspace activity…</p>}><WorkspaceHistory result={jobs} /></Suspense>
  </div>;
}
