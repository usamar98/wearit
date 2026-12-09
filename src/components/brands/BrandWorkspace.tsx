import Link from "./WorkspaceNavLink";
import Image from "next/image";
import { Suspense } from "react";
import { redirect, notFound } from "next/navigation";
import { z } from "zod";
import { adminDb, PlatformError, requireUser } from "@/lib/platform/server";
import { brandCheckoutAvailability } from "@/lib/brands/billing-mode";
import { BusinessPricing } from "./BusinessPricing";
import { businessOffer } from "@/lib/brands/plans";
import { readMemberWallet } from "@/lib/brands/credits";
import { memberStudioPricing } from "@/lib/brands/fal-registry";
import {
  defaultKit,
  firstDesign,
  carouselDesign,
  designFromPhoto,
  isCampaignPhoto,
  type Asset,
  type Campaign,
  type Kit,
  type Product,
} from "@/lib/brands/content";
import { getRadarBrief } from "@/lib/brands/radar-server";
import { readCampaignPackage } from "@/lib/brands/campaign-package-server";
import { designKind, formatConflictMessage, readDesignSlot } from "@/lib/brands/design-storage";
import type { StoredPlan } from "@/lib/brands/campaign-planner";
import WorkspaceTools from "./WorkspaceTools";
import BrandQuickStart from "./BrandQuickStart";
import CampaignDesk from "./CampaignDesk";
import { campaignDeskSchema, deskFormatLabels } from "@/lib/brands/campaign-desk-options";
import BrandEditor from "./BrandEditor";
import CampaignOverview from "./CampaignOverview";
import GenerationStudio from "./GenerationStudio";
import AdvancedStudio from "./AdvancedStudio";
import { advancedTools } from "@/lib/brands/advanced-tools";
import { profileSchema } from "@/lib/brands/fal-contract";
import AdRadar from "./AdRadar";
import DemandRadar from "./DemandRadar";
import CampaignPlanner from "./CampaignPlanner";
import { History } from "lucide-react";
import { workspacePage } from "@/lib/brands/workspace-pages";
import { workspaceSectionFor, workspaceSectionHref, type WorkspaceNavContext } from "@/lib/brands/workspace-sections";
import WorkspaceNavigation from "./WorkspaceNavigation";
import { WorkspacePanel } from "./WorkspaceTransition";
import WorkspaceOverview from "./WorkspaceOverview";
import styles from "./workspace.module.css";
export function privateBrandRoute(path: string) {
  return (
    Boolean(workspacePage(path)) ||
    ["intelligence", "studio"].includes(path) ||
    /^intelligence\/ads\/[a-zA-Z0-9_-]{1,120}$/.test(path)
  );
}
type Query = Record<string, string | string[] | undefined>;
type Membership = {
  workspace_id: string;
  role: "owner" | "editor" | "viewer";
  brand_workspaces: { name: string; owner_id: string };
};
export default async function BrandWorkspace({
  path,
  query,
}: {
  path: string;
  query: Query;
}) {
  const get = (key: string) =>
    typeof query[key] === "string" ? (query[key] as string) : "";
  const view =
    path === "studio"
      ? "studio/photography"
      : path === "intelligence"
        ? "intelligence/ads"
        : path;
  const assetFilters = {
    name: get("assetName").replaceAll("\0", "").trim().slice(0, 160),
    kind: ["product", "logo", "model", "image", "video", "design"].includes(get("assetKind")) ? get("assetKind") : "",
    approval: ["approved", "review"].includes(get("assetApproval")) ? get("assetApproval") : "",
  };
  const libraryParams: Record<string, string> = {};
  if (view === "assets") {
    if (assetFilters.name) libraryParams.assetName = assetFilters.name;
    if (assetFilters.kind) libraryParams.assetKind = assetFilters.kind;
    if (assetFilters.approval) libraryParams.assetApproval = assetFilters.approval;
  }
  const retained = new URLSearchParams(libraryParams);
  for (const k of [
    "workspace",
    "plan",
    "campaign",
    "variant",
    "new",
    "entry",
    "source",
    "format",
    "setup",
    "tool",
    "product",
    "model",
    "reference",
    "research",
    "keyword",
    "season",
    "occasion",
    "language",
    "category",
    "relatedCategories",
    "continue",
    "weights",
    "ad",
    "adId",
    "platform",
    "q",
    "country",
    "page",
  ])
    if (get(k)) retained.set(k, get(k).slice(0, ["keyword","relatedCategories"].includes(k) ? 200 : k==="occasion"?160:120));
  const target =
    "/brands/" +
    path +
    (retained.size ? "?" + retained.toString().replaceAll("+", "%20") : "");
  let user;
  try {
    user = await requireUser();
  } catch (e) {
    if (e instanceof PlatformError && e.status === 401)
      redirect("/login?next=" + encodeURIComponent(target));
    return (
      <section className="brand-wrap brand-intro">
        <h1>Brand workspace</h1>
        <p>
          Account access is awaiting configuration. Explore the guide to turning a product photo into a campaign.
        </p>
        <Link className="brand-primary" href="/brands/fashion-campaign-generator">
          Read the campaign guide
        </Link>
      </section>
    );
  }
  const db = adminDb(),
    members = await db
      .from("brand_members")
      .select("workspace_id,role,brand_workspaces!inner(name,owner_id)")
      .eq("user_id", user.id)
      .order("workspace_id");
  if (members.error)
    throw new Error("Workspace membership is temporarily unavailable.");
  const memberships = (members.data || []) as unknown as Membership[];
  const requested = get("workspace"),
    id = requested || memberships[0]?.workspace_id;
  if (requested && !memberships.some((m) => m.workspace_id === requested))
    notFound();
  if (!id)
    return (
      <WorkspacePanel>
      <section className={styles.welcome}>
        <div className={styles.welcomeForm}>
          <Link className={styles.welcomeHome} href="/">WearBrief</Link>
          <h1>Your first brand workspace</h1>
          <WorkspaceTools
            workspace=""
            view="create"
            canEdit
            kit={defaultKit}
            products={[]}
            assets={[]}
            campaigns={[]}
            returnTo={target}
          />
        </div>
        <figure className={styles.welcomeImage}>
          <Image src="/home-studio/ivory-blazer-model.webp" alt="Ivory tailoring styled on a model" fill sizes="(max-width: 750px) 100vw, 480px" />
          <figcaption>Sample studio photography</figcaption>
        </figure>
      </section>
      </WorkspacePanel>
    );
  const membership = memberships.find((m) => m.workspace_id === id);
  if (!membership) notFound();
  const pageInfo = workspacePage(view);
  const section = workspaceSectionFor(view);
  const creating = view === "dashboard" && get("new") === "1" && !get("campaign") && !get("source") && membership.role !== "viewer";
  const title = creating ? "Create campaign" : pageInfo?.title || "Advertisement details";
  const accountPage = view === "billing" || view === "settings";
  const breadcrumb = creating ? (get("format") === "creator" || get("format") === "talking-creator" ? "AI UGC Studio" : "Product to Ads")
    : accountPage ? "Workspace settings" : section?.label === title ? "Brand Studio" : section?.label;
  const validId = (key: string) => z.uuid().safeParse(get(key)).data;
  const context: WorkspaceNavContext = {
    campaign: validId("campaign"),
    product: validId("product"),
    source: validId("source"),
    sourceKind: view === "studio/media-tools" && ["upscale", "video-upscale"].includes(get("tool")) ? "video" : "photo",
  };
  const entry = get("entry");
  const content = creating ? <NewCampaignDesk workspace={id} membership={membership} user={user}
    entry={entry === "url" || entry === "upload" ? entry : undefined}
    format={campaignDeskSchema.shape.format.safeParse(get("format")).data} /> :
    workspaceContent({ db, view, membership, memberships, user, get, assetFilters, libraryParams });
  // Only the ordinary overview can stream. Verify query-specific resources before sending headers.
  const stream = view === "dashboard" && !get("campaign") && !get("source");
  return (
    <section className={styles.shell}>
      <a className="skip-link" href="#workspace-content">Skip to workspace content</a>
      <div className={styles.frame}>
        <WorkspaceNavigation workspace={id} name={membership.brand_workspaces.name} view={view}
          canCreate={membership.role !== "viewer"} creating={creating} creatingFormat={get("format")} context={context} key={id + "/" + view} />
        <WorkspacePanel className={"brand-work " + styles.content}>
          <header className={styles.pageHeader} id="workspace-content" tabIndex={-1}>
            <div>
              <p className={styles.breadcrumb}>{membership.brand_workspaces.name}<span aria-hidden="true">/</span>{breadcrumb}</p>
              <h1>{title}</h1>
            </div>
            {view === "dashboard" && !creating &&
              <a className={styles.recentShortcut} href="#campaign-desk" aria-label="Jump to recent campaigns" title="Recent campaigns">
                <History size={16} aria-hidden="true" /><span>Recent campaigns</span>
              </a>
            }
          </header>
          {section && section.pages.length > 1 && !creating && !accountPage && <nav className={styles.sectionNav} aria-label={section.label + " tools"}>
            {section.pages.map(([path, label]) => {
              const active = path === view || (path === "intelligence/ads" && view.startsWith("intelligence/ads/"));
              return <Link key={path} href={workspaceSectionHref(path, id, context)}
                aria-current={active ? "page" : undefined}>{label}</Link>;
            })}
          </nav>}
          {accountPage && <nav className={styles.sectionNav} aria-label="Workspace account">
            <Link href={workspaceSectionHref("settings", id)} aria-current={view === "settings" ? "page" : undefined}>Settings</Link>
            <Link href={workspaceSectionHref("billing", id)} aria-current={view === "billing" ? "page" : undefined}>Billing</Link>
          </nav>}
          {view === "dashboard" ? <div>
            {stream ? <Suspense key={creating ? "create" : "overview"} fallback={<p className={styles.activityLoading} role="status">{creating ? "Loading your product and model library…" : "Loading workspace activity…"}</p>}>{content}</Suspense> : await content}
          </div> : await content}
        </WorkspacePanel>
      </div>
    </section>
  );
}

async function NewCampaignDesk({ workspace, membership, user, entry, format }: {
  workspace: string; membership: Membership; user: Awaited<ReturnType<typeof requireUser>>;
  entry?: "url" | "upload"; format?: keyof typeof deskFormatLabels;
}) {
  const db = adminDb();
  const { name, owner_id } = membership.brand_workspaces;
  const [kit, products, assets, wallet] = await Promise.all([
    db.from("brand_kits").select("data").eq("workspace_id", workspace).maybeSingle(),
    db.from("brand_products").select("id,name,asset_id").eq("workspace_id", workspace)
      .order("created_at", { ascending: false }).limit(1000),
    db.from("brand_assets").select("id,name,kind,approved,mime,metadata").eq("workspace_id", workspace)
      .eq("approved", true).in("kind", ["product", "model", "image"]).order("created_at", { ascending: false }).limit(1000),
    readMemberWallet(owner_id, membership.role, user),
  ]);
  if (kit.error || products.error || assets.error) throw new Error("Could not load your campaign library.");
  return <CampaignDesk key={[workspace, entry, format].join("/")} workspace={workspace} entry={entry} initialFormat={format}
    pricing={memberStudioPricing(process.env, membership.role, wallet)} kit={{ ...defaultKit, name, ...kit.data?.data }}
    products={products.data ?? []} assets={assets.data ?? []} />;
}

async function workspaceContent({ db, view, membership, memberships, user, get, assetFilters, libraryParams }: {
  db: ReturnType<typeof adminDb>;
  view: string;
  membership: Membership;
  memberships: Membership[];
  user: Awaited<ReturnType<typeof requireUser>>;
  get: (key: string) => string;
  assetFilters: { name: string; kind: string; approval: string };
  libraryParams: Record<string, string>;
}) {
  const { workspace_id: id, brand_workspaces: workspace, role } = membership;
  const checkout = brandCheckoutAvailability(user.id);
  const href = (p: string, more: Record<string, string> = {}) =>
    "/brands/" + p + "?" + new URLSearchParams({ workspace: id, ...more });
  const pageSize = 36;
  const page = Math.min(
    10000,
    Math.max(1, Number.parseInt(get("page"), 10) || 1),
  );
  const start = (page - 1) * pageSize;
  const inStudio = view.startsWith("studio/");
  const planner = view === "campaigns/planner";
  const demand = view === "intelligence/demand";
  const selectedId = get("campaign");
  const variantParam = get("variant");
  if (variantParam && (!selectedId || !["studio/image-ads","studio/carousel-ads"].includes(view) || !/^(?:[1-9]|1[0-2])$/.test(variantParam))) notFound();
  const variant = variantParam ? Number(variantParam) : 1;
  const sourceId = get("source");
  const modelId = get("model");
  const toolsForPage = advancedTools.filter(tool => tool.path === view);
  const requestedTool = get("tool") === "upscale" ? "video-upscale" : get("tool");
  const activeTool = toolsForPage.find(tool => tool.key === requestedTool) ?? toolsForPage[0];
  const requestedProduct = planner || view === "studio/photography" || (activeTool && activeTool.key !== "brand-model") ? get("product") : "";
  if (requestedProduct && !z.uuid().safeParse(requestedProduct).success) notFound();
  if (activeTool && requestedTool && activeTool.key !== requestedTool) notFound();
  if (modelId && (view !== "studio/photography" || !z.uuid().safeParse(modelId).success)) notFound();
  const overview = view === "campaigns" && !!selectedId;
  const standaloneVideoUpscale = activeTool?.key === "video-upscale" && Boolean(requestedProduct);
  if (sourceId && ((!selectedId && !standaloneVideoUpscale) || !inStudio || !z.uuid().safeParse(sourceId).success)) notFound();
  if (selectedId && !z.uuid().safeParse(selectedId).success) notFound();
  const dashboard = view === "dashboard";
  const editing = view === "studio/image-ads" || view === "studio/carousel-ads";
  const campaignProduct = editing || overview || (inStudio && Boolean(selectedId));
  const campaignListView = view === "campaigns" && !overview;
  const empty = { data: [], count: null, error: null };
  const needsWallet = dashboard || planner || inStudio || view === "campaigns" || view === "billing" || view.startsWith("intelligence/");
  const needsKit = dashboard || planner || (inStudio && !activeTool) || view === "brand-kit" || campaignListView;
  const kind = view === "studio/carousel-ads" ? "carousel" : "image";
  const walletRead = needsWallet ? readMemberWallet(workspace.owner_id, role, user) : null;

  async function readCampaigns() {
    if (!dashboard && !selectedId && !editing && !campaignListView) return empty;
    let fields = "id,name,approved";
    if (dashboard) fields = "id,name,approved,revision,product:brand_products(id,name,asset_id)";
    else if (editing) fields = "id,name,approved,product_id,brief,revision,design"+(variant>1?",planner":"")+",product:brand_products(*)";
    else if (overview) fields = "id,name,product_id,revision,product:brand_products(id,name,asset_id)";
    else if (inStudio && selectedId) fields = "id,name,product_id,brief,product:brand_products(id,name,asset_id)";
    else if (selectedId) fields = "id,name,product_id,brief";
    let query = db.from("brand_campaigns").select(fields, campaignListView ? { count: "exact" } : {})
      .eq("workspace_id", id);
    if (selectedId && !dashboard) query = query.eq("id", selectedId);
    const offset = campaignListView ? start : 0;
    const limit = campaignListView ? pageSize : dashboard ? 6 : 1;
    const rows = await query.order("updated_at", { ascending: false }).range(offset, offset + limit - 1);
    if (!dashboard || !selectedId || rows.error || rows.data?.some(row => (row as unknown as Campaign).id === selectedId)) return rows;
    const earlier = await db.from("brand_campaigns").select(fields).eq("workspace_id", id).eq("id", selectedId).maybeSingle();
    if (earlier.error) throw new Error("The campaign could not be loaded.");
    if (!earlier.data) notFound();
    return { ...rows, data: [...(rows.data || []), earlier.data] };
  }
  const campaignRows = readCampaigns();

  async function readPackage() {
    if (!overview && !dashboard) return null;
    const campaignId = selectedId || ((await campaignRows).data?.[0] as unknown as Campaign | undefined)?.id;
    if (!campaignId) return null;
    try {
      return await readCampaignPackage(id, campaignId);
    } catch (error) {
      if (error instanceof PlatformError && error.status === 404) {
        if (selectedId) notFound();
        return null;
      }
      throw error;
    }
  }

  async function readProducts() {
    if (activeTool?.key === "brand-model" && !selectedId) return empty;
    if (!dashboard && !inStudio && !planner && !demand && view !== "products" && view !== "campaigns") return empty;
    const paginated = view === "products";
    const fields = dashboard || editing ? "id" : campaignListView ? "id,name,price_cents,currency"
      : planner || demand ? "id,name,category,colors,materials,asset_id" : inStudio ? "id,name,asset_id" : "*";
    const query = db.from("brand_products").select(fields, dashboard || paginated ? { count: "exact" } : {})
      .eq("workspace_id", id);
    // The campaign's composite foreign key identifies its exact workspace garment,
    // including products too old to appear on the first library page.
    if (campaignProduct && activeTool?.key !== "outfit") {
      const rows = await campaignRows;
      const target = rows.data?.[0] as unknown as { product: Product } | undefined;
      if (target?.product) return { ...empty, data: [target.product] };
      if (selectedId || rows.error) return empty;
      // No existing draft. Distinguish a new workspace from one ready to create a brief.
      return query.limit(1);
    }
    const offset = paginated ? start : 0;
    const limit = paginated ? pageSize : dashboard ? 1 : 1000;
    return query.order("created_at", { ascending: false }).range(offset, offset + limit - 1);
  }

  async function readAssets() {
    const paginated = view === "assets";
    if (!dashboard && !inStudio && !paginated && view !== "products" && view !== "brand-kit" && !campaignListView) return empty;
    const table = db.from("brand_assets");
    const rows = paginated || inStudio || dashboard
      ? table.select("id,name,kind,approved,mime,metadata", paginated ? { count: "exact" } : {})
      : table.select("id,name,kind,approved,mime");
    let query = rows.eq("workspace_id", id);
    if (editing) query = query.in("kind", ["product", "logo", "image", "design", "video"]);
    if (paginated) {
      // PostgreSQL's ***= prefix searches a literal substring, including %, _ and *.
      if (assetFilters.name) query = query.regexIMatch("name", "***=" + assetFilters.name);
      if (assetFilters.kind) query = query.eq("kind", assetFilters.kind);
      if (assetFilters.approval) query = query.eq("approved", assetFilters.approval === "approved");
    }
    if (view === "brand-kit") query = query.eq("kind", "logo");
    if (view === "products" || campaignListView) query = query.eq("kind", "product");
    if (activeTool?.key === "brand-model") query = query.in("kind", ["image", "model"]);
    const offset = paginated ? start : 0;
    const limit = paginated ? pageSize : dashboard || campaignListView ? 6 : 1000;
    return query.order("created_at", { ascending: false }).order("id", { ascending: false }).range(offset, offset + limit - 1);
  }

  async function readEditorSlot() {
    if (!editing) return null;
    const [campaignId, entitlement] = await Promise.all([
      selectedId || campaignRows.then(rows => (rows.data?.[0] as unknown as { id: string } | undefined)?.id),
      kind === "carousel" ? walletRead : null,
    ]);
    if (!campaignId || (kind === "carousel" && entitlement?.plan !== "pro" && entitlement?.plan !== "max")) return null;
    return readDesignSlot(db, id, campaignId, kind, variant);
  }
  async function readHistory() {
    const history = await db.from("brand_jobs").select("id,operation,state,created_at")
      .eq("workspace_id", id).order("created_at", { ascending: false }).limit(12);
    return history.error ? null : history.data;
  }
  const [wallet, k, p, a, c, s, slot, campaignPackage, approvedExamples] = await Promise.all([
    walletRead,
    needsKit ? db.from("brand_kits").select("data").eq("workspace_id", id).maybeSingle() : { data: null, error: null },
    readProducts(), readAssets(), campaignRows,
    dashboard ? db
      .from("brand_ad_references")
      .select("id,ad", { count: "exact" })
      .eq("workspace_id", id)
      .eq("saved", true)
      .order("created_at", { ascending: false })
      .limit(3) : empty,
    readEditorSlot(),
    readPackage(),
    dashboard ? db.from("brand_assets").select("id,name,kind,approved,mime,metadata")
      .eq("workspace_id", id).eq("approved", true).in("kind", ["design", "image", "video"])
      .order("created_at", { ascending: false }).order("id", { ascending: false }).limit(60) : empty,
  ]);
  const library = view === "assets" ? a : view === "products" ? p : campaignListView ? c : null;
  if (library && page > 1 && (library.error?.code === "PGRST103" || (!library.error && !library.data?.length))) {
    redirect(href(view, libraryParams));
  }
  if ([k, p, a, c, s].some((r) => r.error))
    throw new Error(
      "Your workspace could not be loaded. Check the business migrations.",
    );
  const kit = { ...defaultKit, name: workspace.name, ...k.data?.data } as Kit,
    products = (p.data || []) as unknown as Product[],
    assets = (a.data || []) as Asset[],
    campaigns = (c.data || []) as unknown as Campaign[];
  const campaign =
    campaigns.find((c) => c.id === get("campaign")) ||
    (!get("campaign") ? campaigns[0] : null);
  if (get("campaign") && !campaign) notFound();
  if (requestedProduct && campaign && requestedProduct !== campaign.product_id) notFound();
  const productKey = campaign?.product_id || requestedProduct;
  let product = products.find((p) => p.id === productKey);
  const editingCampaignProduct = view === "products" && !!selectedId && get("continue") === "campaign";
  if ((inStudio || overview || planner || editingCampaignProduct) && productKey && !product) {
    const row = await db
      .from("brand_products")
      .select("*")
      .eq("workspace_id", id)
      .eq("id", productKey)
      .maybeSingle();
    if (row.error) throw new Error("Campaign product unavailable.");
    if (row.data) {
      product = row.data as Product;
      products.push(product);
    }
  }
  if (requestedProduct && !product) notFound();
  async function getAsset(assetId: string) {
    let selected = assets.find(asset => asset.id === assetId);
    if (!selected) {
      const row = await db.from("brand_assets").select("id,name,kind,approved,mime,metadata")
        .eq("workspace_id", id).eq("id", assetId).maybeSingle();
      if (row.error) throw new Error("The selected asset could not be loaded.");
      selected = row.data ?? undefined;
      if (selected) assets.push(selected);
    }
    return selected;
  }
  if (sourceId) {
    const selected = await getAsset(sourceId);
    if (!selected || !product) notFound();
    if (activeTool?.key === "video-upscale") {
      if (selected.kind !== "video" || !selected.approved || selected.metadata?.productId !== product.id ||
        (selected.metadata?.campaignId && selected.metadata.campaignId !== selectedId)) notFound();
    } else if (!isCampaignPhoto(selected, product, selectedId)) notFound();
  }
  let studioSource = sourceId;
  const savedSource = campaign?.brief?.sourceAssetId;
  if (!studioSource && savedSource && product && (editing || view === "studio/video-ads")) {
    const saved = await getAsset(savedSource);
    if (saved && isCampaignPhoto(saved, product, campaign?.id)) studioSource = saved.id;
  }
  const desk = selectedId ? campaignDeskSchema.safeParse(campaign?.brief?.desk).data : undefined;
  let initialModelId = view === "studio/photography" ? modelId || desk?.modelId : undefined;
  if (initialModelId) {
    const model = await getAsset(initialModelId);
    if (!model?.approved || (model.kind !== "model" && !(model.kind === "image" &&
      model.metadata?.syntheticModel === true && profileSchema.safeParse(model.metadata.modelProfile).success))) {
      if (modelId) notFound();
      initialModelId = undefined;
    }
  }
  const listCount = library?.count;
  const reference = get("reference");
  const direction =
    view === "campaigns" &&
    (wallet?.plan === "pro" || wallet?.plan === "max") &&
    z.uuid().safeParse(reference).success
      ? await getRadarBrief(id, reference)
      : null;
  const extended = wallet?.plan === "pro" || wallet?.plan === "max";
  const legacy = campaign?.design;
  const legacyKind = slot && legacy ? designKind(legacy) : null;
  const conflict = slot && !slot.separateFormats && legacyKind !== kind ? legacyKind : null;
  const existingDesign = slot?.version?.design ?? (variant===1 && legacyKind === kind ? legacy : null);
  const baseDesign = slot && product && campaign && !conflict
    ? existingDesign ?? (variant===1 && kind === "carousel" && legacy?.cards.length === 1
        ? legacy : firstDesign(kit, product, campaign.brief))
    : null;
  const selectedPlan=(campaign as (Campaign & {planner?:StoredPlan}) | null)?.planner;
  if (baseDesign && !existingDesign && variant>1 && selectedPlan?.approvedAt) {
    const headline=selectedPlan.creative.headlines[variant-1], caption=selectedPlan.creative.captions[variant-1];
    if (headline) baseDesign.cards[0].title=headline.slice(0,160);
    if (caption) baseDesign.cards[0].caption=caption.slice(0,160);
  }
  const openingDesign = baseDesign && product ? designFromPhoto(
    kind === "carousel" ? carouselDesign(baseDesign, product) : baseDesign,
    sourceId || (!existingDesign ? studioSource : undefined),
  ) : null;
  const tools =
    view === "campaigns" && reference && !extended ? (
      <div className="brand-form">
        <p>
          Both business plans let you turn a saved ad into an original campaign brief.
        </p>
        <Link href={href("billing")}>View business plans</Link> ·{" "}
        <Link href={href("campaigns")}>Start an independent campaign</Link>
      </div>
    ) : (
      <WorkspaceTools
        key={editingCampaignProduct ? selectedId : view}
        canEdit={role !== "viewer"}
        campaignProduct={editingCampaignProduct && product ? { campaign: selectedId, product } : undefined}
        workspace={id}
        view={view}
        kit={kit}
        products={products}
        assets={assets}
        campaigns={campaigns}
        assetFilters={view === "assets" ? assetFilters : undefined}
        assetCount={view === "assets" ? a.count ?? 0 : undefined}
        direction={direction?.direction}
        experiments={direction?.experiments}
        plannerHandoff={view==="products" && get("continue")==="planner" ? {
          ...(z.uuid().safeParse(get("research")).success?{research:get("research"),keyword:get("keyword").slice(0,200)}:{}),
          ...(z.uuid().safeParse(reference).success?{reference}:{}),
          ...(get("country")?{country:get("country").slice(0,2)}:{}),...(get("language")?{language:get("language").slice(0,2)}:{}),
          ...(get("occasion")?{occasion:get("occasion").slice(0,160)}:{}),
          ...(get("season")?{season:get("season").slice(0,10)}:{}),...(get("category")?{category:get("category").slice(0,160)}:{}),
          ...(get("relatedCategories")?{relatedCategories:get("relatedCategories").slice(0,200)}:{}),...(get("weights")?{weights:get("weights").slice(0,24)}:{})
        } : undefined}
        extended={extended}
      />
    );
  const canEdit = role === "owner" || role === "editor";
  const setup =
    canEdit && (dashboard ? !campaigns.length : !products.length) ? (
      <BrandQuickStart
        guided={dashboard}
        workspace={id}
        kit={kit}
        assets={assets}
        extended={extended}
        initialOutput={
          view === "studio/video-ads"
            ? "Video"
            : view === "studio/photography"
              ? "Product photography"
              : view === "studio/carousel-ads"
                ? "Carousel"
                : view === "studio/image-ads"
                  ? "Static ad"
                  : undefined
        }
      />
    ) : null;
  return (
    <>
          {view === "dashboard" && wallet && (
            <WorkspaceOverview workspace={id} canEdit={canEdit} campaigns={campaigns} activeCampaignId={campaign?.id}
              workflowFirst={Boolean(selectedId) || campaigns.length === 0}
              record={campaignPackage} canExport={extended && canEdit} assets={assets} examples={(approvedExamples.data ?? []) as Asset[]} jobs={readHistory()}
              references={s.data || []} wallet={wallet} kit={kit} products={p.count ?? 0} saved={s.count ?? 0} setup={setup} />
          )}
          {demand && <DemandRadar key={id} workspace={id} products={products} canEdit={canEdit} complimentary={!!wallet?.complimentary}/>}
          {planner && <CampaignPlanner key={[id,selectedId,requestedProduct,get("research"),get("keyword"),reference,get("occasion"),get("country"),get("language"),get("season")].join("/")} workspace={id}
            products={products} kit={kit} canEdit={canEdit} initialProduct={requestedProduct || campaign?.product_id || ""} campaign={selectedId}
            research={get("research")} keyword={get("keyword")} reference={reference}
            country={get("country")} language={get("language")} occasion={get("occasion").slice(0,160)}
            season={get("season")} category={get("category").slice(0,160)} relatedCategories={get("relatedCategories").slice(0,200)} weights={get("weights")} complimentary={!!wallet?.complimentary}
            quotes={wallet ? memberStudioPricing(process.env,role,wallet).quotes.filter(q=>q.key==="standard" || q.key==="video-fashion-film") : []}/>}
          {view.startsWith("intelligence") && !demand && (
            <AdRadar
              campaign={selectedId && campaign ? { id: campaign.id, name: campaign.name } : undefined}
              canEdit={canEdit}
              complimentary={wallet?.complimentary}
              initialQuery={get("q").slice(0, 100)}
              initialCountry={get("country")}
              workspaceId={id}
              view={
                view.includes("competitors")
                  ? "competitors"
                  : view.includes("saved")
                    ? "saved"
                    : "ads"
              }
              adId={view.split("/")[2] || get("ad") || get("adId") || undefined}
              platform={get("platform") === "tiktok" ? "tiktok" : "meta"}
            />
          )}
          {[
            "products",
            "assets",
            "brand-kit",
            "campaigns",
            "settings",
          ].includes(view) && !overview && tools}
          {overview && campaign && product && <>
            <div className="brand-toolbar"><Link href={href("campaigns")}>All campaigns</Link></div>
            <CampaignOverview workspace={id} campaign={campaign} product={product} record={campaignPackage}
              canEdit={canEdit} canExport={extended && canEdit} />
          </>}
          {listCount != null && (listCount > pageSize || page > 1) && (
            <nav aria-label="Library pages" className="brand-toolbar">
              {page > 1 && (
                <Link href={href(view, { ...libraryParams, page: String(page - 1) })}>
                  Previous page
                </Link>
              )}
              <span>
                Page {page} of {Math.max(1, Math.ceil(listCount / pageSize))}
              </span>
              {page * pageSize < listCount && (
                <Link href={href(view, { ...libraryParams, page: String(page + 1) })}>
                  Next page
                </Link>
              )}
            </nav>
          )}
          {view === "settings" && (
            <div className="brand-form">
              <h2>Your workspaces</h2>
              {memberships.map((m) => (
                <p key={m.workspace_id}>
                  <Link href={"/brands/dashboard?workspace=" + m.workspace_id}>
                    {m.brand_workspaces.name}
                  </Link>
                </p>
              ))}
              <p>Membership role · {role}</p>
            </div>
          )}
          {view.startsWith("studio/") && !activeTool && setup}
          {inStudio && selectedId && campaign && (
            <div className="brand-toolbar">
              <Link href={href("dashboard", { campaign: campaign.id })}>Back to campaign workflow</Link>
            </div>
          )}
          {activeTool && <>
            {activeTool.key !== "brand-model" && <div className="brand-toolbar">
              {campaign ? <Link href={href("campaigns", { campaign: campaign.id })}>{campaign.name} · Overview and downloads</Link> :
                <Link href={href("campaigns")}>Choose a campaign to keep its outputs together</Link>}
            </div>}
            <AdvancedStudio workspaceId={id} products={products} assets={assets} initialTool={activeTool.key}
              canEdit={canEdit} campaignId={selectedId || undefined} initialProductId={product?.id} initialSourceId={sourceId || undefined}
              pricing={wallet ? memberStudioPricing(process.env, role, wallet) : undefined} />
          </>}
          {!setup &&
            (view === "studio/photography" || view === "studio/video-ads") && (
              <GenerationStudio
                key={[id, view, selectedId, studioSource, modelId, requestedProduct, get("setup"), get("format")].join("/")}
                workspaceId={id}
                products={products}
                assets={assets}
                mode={view.endsWith("video-ads") ? "video" : "photography"}
                allowBatch={wallet?.plan === "max"}
                pricing={wallet ? memberStudioPricing(process.env, role, wallet) : undefined}
                campaignId={get("campaign") ? campaign?.id : undefined}
                initialVideoFormat={view === "studio/video-ads" ? get("format") : undefined}
                initialStyle={view === "studio/photography" && (get("setup") === "on-model" || initialModelId)
                  ? "On-model" : (get("campaign") ? campaign?.brief.style : "") || kit.photography}
                initialProductId={
                  get("campaign") ? campaign?.product_id : requestedProduct || undefined
                }
                initialSourceId={studioSource || undefined}
                initialModelId={initialModelId}
                desk={desk}
              />
            )}
          {!setup &&
            (view === "studio/image-ads" || view === "studio/carousel-ads") &&
            (view === "studio/carousel-ads" && !extended ? (
              <div className="brand-form">
                <p>
                  Both business plans include three to ten editable carousel cards
                  and campaign ZIP exports.
                </p>
                <Link href={href("billing")}>View business plans</Link>
              </div>
            ) : conflict && campaign ? (
              <div className="brand-form">
                <h2>{campaign.name}</h2>
                {desk && <details className={styles.briefDetails}>
                  <summary>Creative brief · {deskFormatLabels[desk.format]}</summary>
                  <dl>
                    {desk.hook && <><dt>Opening hook</dt><dd>{desk.hook}</dd></>}
                    {desk.location && <><dt>Location</dt><dd>{desk.location}</dd></>}
                    {desk.prompt && <><dt>Creative prompt</dt><dd>{desk.prompt}</dd></>}
                    <dt>Aspect ratio</dt><dd>{desk.ratio}</dd>
                  </dl>
                </details>}
                <p>{formatConflictMessage(conflict)}</p>
                <p>You can keep both formats in this campaign after the Campaign Builder database update.</p>
                <Link href={href(conflict === "image" ? "studio/image-ads" : "studio/carousel-ads", { campaign: campaign.id })}>
                  Open saved {conflict === "image" ? "image ad" : "carousel"}
                </Link>{" · "}
                <Link href={href("campaigns")}>Create another campaign</Link>
              </div>
            ) : campaign && product ? (
              <>
                <div className="brand-toolbar">
                  <Link href={href("campaigns", { campaign: campaign.id })}>Campaign overview and downloads</Link>
                  <Link
                    href={href("studio/photography", { campaign: campaign.id })}
                  >
                    Generate campaign photography
                  </Link>
                </div>
                <h2>{campaign.name}</h2>
                {slot && !slot.separateFormats && (
                  <p>Until the Campaign Builder database update, this campaign can save one ad format. Create another campaign to save a second format.</p>
                )}
                <BrandEditor
                  kind={kind}
                  variant={variant}
                  variantLabel={slot?.version?.label ?? undefined}
                  complimentary={wallet?.complimentary}
                  key={[campaign.id, view, sourceId, variant].join("/")}
                  workspace={id}
                  campaign={campaign.id}
                  initial={openingDesign!}
                  assets={assets}
                  revision={variant===1 ? campaign.revision : slot?.version?.revision ?? 0}
                  approvedRevision={slot?.version?.revision ?? (variant===1 ? campaign.revision : 0)}
                  approved={Boolean((slot?.version?.approved ?? (variant===1 && campaign.approved)) && openingDesign === existingDesign)}
                  packageAvailable={slot?.separateFormats}
                  canExport={Boolean(wallet?.plan)}
                  extended={extended}
                  aiCopy={
                    Boolean(wallet?.plan) &&
                    process.env.ENABLE_BRAND_COPY === "true"
                  }
                />
              </>
            ) : (
              <div className="brand-form">
                <p>
                  Create a campaign brief to open the editor with your product
                  and brand styling.
                </p>
                <Link href={href("campaigns")}>Create campaign brief</Link>
              </div>
            ))}
          {view === "billing" && wallet && (
            <>
              {wallet.complimentary ? <p>Admin testing includes Brand Max features at no charge. Provider limits apply.</p> : <p>
                {wallet.offer ? businessOffer(wallet.offer).name : wallet.plan ? "Brand " + wallet.plan : "Free workspace"} ·{" "}
                {wallet.generation} generation credits · {wallet.research}{" "}
                research credits
                {wallet.expiresAt
                  ? " · Access through " + wallet.expiresAt.slice(0, 10)
                  : ""}
              </p>}
              {!wallet.complimentary && (role !== "owner" ? <p>Only the workspace owner can purchase a plan.</p>
                : !checkout.allowed ? <p>Checkout is currently unavailable for this workspace.</p>
                : !checkout.live ? <p>Test checkout is enabled for this workspace.</p> : null)}
              {!wallet.complimentary && <BusinessPricing checkout={{ workspaceId: id, owner: role === "owner", activeOffer: wallet.offer, ...checkout }} />}
              <h2>Purchase history</h2>
              {wallet.purchases.length ? (
                wallet.purchases.map((p) => (
                  <form
                    key={p.id}
                    method="post"
                    action="/api/brands/billing/portal"
                  >
                    <input type="hidden" name="workspaceId" value={id} />
                    <input type="hidden" name="purchaseId" value={p.id} />
                    <p>
                      {p.offer ? businessOffer(p.offer).name : "Brand " + p.plan} · {p.state} · {p.purchased_at.slice(0, 10)}{" "}
                      <button>Billing portal</button>
                    </p>
                  </form>
                ))
              ) : (
                <p>No purchases recorded.</p>
              )}
            </>
          )}
    </>
  );
}
