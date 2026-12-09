import Image from "next/image";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { adminDb, PlatformError, requireUser } from "@/lib/platform/server";
import { brandCheckoutAvailability } from "@/lib/brands/billing-mode";
import { defaultBrief, defaultKit, isCampaignPhoto, type Asset, type Brief, type Product } from "@/lib/brands/content";
import { readMemberWallet } from "@/lib/brands/credits";
import { isMicroLook } from "@/lib/brands/micro-look";
import { businessOffer } from "@/lib/brands/plans";
import { workspacePage } from "@/lib/brands/workspace-pages";
import { BusinessPricing } from "./BusinessPricing";
import MicroBillingStart from "./MicroBillingStart";
import MicroCampaignStart from "./MicroCampaignStart";
import MicroCampaignPack from "./MicroCampaignPack";
import styles from "./micro-dashboard.module.css";

export function privateBrandRoute(path: string) {
  return Boolean(workspacePage(path)) || ["intelligence", "studio", "product-to-ads", "ugc-studio"].includes(path) ||
    /^intelligence\/ads\/[a-zA-Z0-9_-]{1,120}$/.test(path);
}
type Query = Record<string, string | string[] | undefined>;
type Membership = {
  workspace_id: string;
  role: "owner" | "editor" | "viewer";
  brand_workspaces: { name: string; owner_id: string };
};
type SavedCampaign = { id: string; name: string; brief: Brief; product_id: string; product: Product };
function dashboard(workspace = "", campaign = "", page = 1) {
  const params = new URLSearchParams();
  if (workspace) params.set("workspace", workspace);
  if (campaign) params.set("campaign", campaign);
  if (page > 1) params.set("page", String(page));
  return "/brands/dashboard" + (params.size ? "?" + params : "");
}

export default async function BrandWorkspace({ path, query }: { path: string; query: Query }) {
  const get = (key: string) => typeof query[key] === "string" ? query[key] : "";
  const requested = get("workspace"), campaignId = get("campaign");
  const billing = path === "billing";
  const plan = ["lifetime", "monthly", "yearly"].includes(get("plan")) ? get("plan") : "";
  const billingParams = new URLSearchParams();
  if (requested) billingParams.set("workspace", requested);
  if (plan) billingParams.set("plan", plan);
  const billingTarget = "/brands/billing" + (billingParams.size ? "?" + billingParams : "");
  const campaignTarget = dashboard(requested, campaignId);
  const createIntent = !campaignId && get("new") === "1";
  const target = billing ? billingTarget : campaignTarget + (createIntent ? (requested ? "&new=1" : "?new=1") : "");
  let user;
  try { user = await requireUser(); } catch (e) {
    if (e instanceof PlatformError && e.status === 401) redirect("/login?next=" + encodeURIComponent(target));
    if (!(e instanceof PlatformError) || e.status !== 503) throw e;
    return <section className="brand-wrap brand-intro"><h1>Campaign workspace</h1><p>Account access is temporarily unavailable.</p><Link href="/brands/pricing">View pricing</Link></section>;
  }
  if ((requested && !z.uuid().safeParse(requested).success) || (campaignId && !z.uuid().safeParse(campaignId).success)) notFound();
  const db = adminDb();
  const members = await db.from("brand_members").select("workspace_id,role,brand_workspaces!inner(name,owner_id)").eq("user_id", user.id).order("workspace_id");
  if (members.error) throw new Error("Could not load your workspace.");
  const memberships = (members.data || []) as unknown as Membership[];
  const member = requested ? memberships.find(row => row.workspace_id === requested) : memberships[0];
  if ((requested || campaignId) && !member) notFound();
  const workspace = member?.workspace_id || "", canEdit = member?.role !== "viewer";
  if (!billing && path !== "dashboard") redirect(dashboard(workspace, campaignId));
  const pricingHref = member ? "/brands/billing?workspace=" + workspace : "/brands/pricing";
  const campaign = campaignId && !billing ? await (async () => {
    const row = await db.from("brand_campaigns").select("id,name,product_id,brief,product:brand_products(*)")
      .eq("workspace_id", workspace).eq("id", campaignId).maybeSingle();
    if (row.error) throw new Error("Could not load your campaign.");
    if (!row.data) notFound();
    return row.data as unknown as SavedCampaign;
  })() : null;
  const page = Math.min(100000, Math.max(1, parseInt(get("page"), 10) || 1));
  const pageSize = 12;
  const assetIds = [campaign?.product?.asset_id, campaign?.brief?.sourceAssetId].filter((id): id is string => !!id && z.uuid().safeParse(id).success);
  const [kitRow, assetRows, recent, wallet] = await Promise.all([
    campaign ? db.from("brand_kits").select("data").eq("workspace_id", workspace).maybeSingle() : null,
    assetIds.length ? db.from("brand_assets").select("id,name,kind,approved,mime,metadata").eq("workspace_id", workspace).in("id", assetIds) : null,
    !billing && !campaign && member ? db.from("brand_campaigns").select("id,name")
      .eq("workspace_id", workspace).order("created_at", { ascending: false }).order("id")
      .range((page - 1) * pageSize, page * pageSize) : null,
    (campaign || billing) && member ? readMemberWallet(member.brand_workspaces.owner_id, member.role, user) : null,
  ]);
  if (kitRow?.error || assetRows?.error || recent?.error) throw new Error("Could not load your campaign materials.");
  const assets = (assetRows?.data || []) as Asset[];
  const product = campaign?.product;
  const brief = { ...defaultBrief, ...campaign?.brief };
  const storedKit = kitRow?.data?.data || {};
  const kit = { ...defaultKit, name: member?.brand_workspaces.name || "", ...storedKit };
  // The automatic workspace label is only for navigation, never ad copy.
  if (kit.name === "My studio" && Object.keys(storedKit).every(key => key === "name" || key === "firstOutput")) {
    kit.name = "";
  }
  const look = campaign && product && assets.find(asset => asset.id === brief.sourceAssetId && isMicroLook(asset) && isCampaignPhoto(asset, product, campaign.id));
  const step = look ? 3 : campaign && product?.asset_id ? 2 : 1;
  return <div className={styles.shell}>
    <header className={styles.mast}><Link className="wordmark" href="/">Wear<i>Brief</i><span>.</span></Link>
      <nav aria-label="Workspace"><Link href={dashboard(workspace)} aria-current={billing ? undefined : "page"}>Campaigns</Link>
        <Link href={pricingHref} aria-current={billing ? "page" : undefined}>Pricing</Link>
        <Link href="/account/settings">Account</Link></nav></header>
    <div className={styles.inner}>
      {billing ? <>
        <h1>Pricing &amp; billing</h1>
        {member && wallet ? <>
          <p>{wallet.complimentary ? "Complimentary testing access" : wallet.offer ? businessOffer(wallet.offer).name : wallet.plan ? "Brand " + wallet.plan : "Free workspace"} · {member.brand_workspaces.name}</p>
          {!wallet.complimentary && <BusinessPricing checkout={{workspaceId: workspace, owner: member.role === "owner", activeOffer: wallet.offer, ...brandCheckoutAvailability(user.id)}} />}
          {member.role !== "owner" && <p>Your workspace owner manages billing.</p>}
          {member.role === "owner" && <section><h2>Purchase history</h2>{wallet.purchases.length ? wallet.purchases.map(p =>
            <form key={p.id} method="post" action="/api/brands/billing/portal"><input type="hidden" name="workspaceId" value={workspace} /><input type="hidden" name="purchaseId" value={p.id} />
              <p>{p.offer ? businessOffer(p.offer).name : "Brand " + p.plan} · {p.state} · {p.purchased_at.slice(0, 10)} <button className="brand-secondary">Billing portal</button></p>
            </form>) : <p>No purchases recorded.</p>}</section>}
        </> : <MicroBillingStart plan={plan} />}
      </> : <>
        <div className={styles.intro}><div>{campaign && <Link href={dashboard(workspace)} className={styles.back}>← All campaigns</Link>}
          <h1>{campaign ? campaign.name : "Create a campaign"}</h1>
          {!campaign && <p>Turn one product photo into an image ad, a carousel and a short video.</p>}</div>
          {memberships.length > 1 && <details className={styles.switcher}><summary>{member?.brand_workspaces.name}</summary>
            {memberships.map(m => <Link key={m.workspace_id} href={dashboard(m.workspace_id)}>{m.brand_workspaces.name}</Link>)}</details>}</div>
        <ol className={styles.steps} aria-label="Campaign progress">{["Add product","Approve look","Download ad pack"].map((label, i) =>
          <li key={label} aria-current={step === i + 1 ? "step" : undefined} data-done={step > i + 1}><span>{step > i + 1 ? "✓" : i + 1}</span>{label}</li>)}</ol>
        {!campaign && !canEdit ? <p>Your workspace is read-only. Open a saved campaign below to review it.</p> :
          look && product && campaign ? <MicroCampaignPack key={look.id} workspace={workspace} campaign={campaign.id} product={product} photo={look} kit={kit} brief={brief} canEdit={canEdit} canExport={canEdit && (wallet?.plan === "pro" || wallet?.plan === "max")} /> :
          <div className={campaign ? styles.active : styles.start}><MicroCampaignStart key={workspace + "/" + (campaign?.id || "")} workspace={workspace} canEdit={canEdit} campaign={campaign?.id} product={product} kit={kit} assets={assets} />
            {!campaign && <figure className={styles.example}><Image unoptimized loading="eager" src="/home-studio/ivory-blazer-model.webp" alt="Approved on-model look for an ivory blazer" width={640} height={760} sizes="(max-width: 700px) 100vw, 380px" />
              <figcaption><Image unoptimized loading="eager" src="/home-studio/ivory-blazer-upload.webp" alt="Original ivory blazer product photo" width={66} height={77} /><span>Sample campaign<br /><strong>Ivory tailoring</strong></span></figcaption></figure>}</div>}
        {!campaign && ((recent?.data?.length || 0) > 0 || page > 1) && <section className={styles.history}><h2>Your campaigns</h2>
          <ul>{recent?.data?.slice(0,pageSize).map(item => <li key={item.id}><Link href={dashboard(workspace,item.id)}>{item.name}<span aria-hidden="true">↗</span></Link></li>)}</ul>
          <nav aria-label="Campaign list pages">{page > 1 && <Link href={dashboard(workspace,"",page-1)}>Previous campaigns</Link>}
            {(recent?.data?.length || 0) > pageSize && <Link href={dashboard(workspace,"",page+1)}>More campaigns</Link>}</nav></section>}
      </>}
    </div>
  </div>;
}
