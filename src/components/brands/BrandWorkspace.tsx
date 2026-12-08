import Link from "next/link";
import { Suspense } from "react";
import { redirect, notFound } from "next/navigation";
import { z } from "zod";
import { adminDb, PlatformError, requireUser } from "@/lib/platform/server";
import { brandCheckoutAvailability } from "@/lib/brands/billing-mode";
import { BusinessPricing } from "./BusinessPricing";
import { businessOffer } from "@/lib/brands/plans";
import { readBrandWallet } from "@/lib/brands/credits";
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
import { designKind, formatConflictMessage, readDesignSlot } from "@/lib/brands/design-storage";
import WorkspaceTools from "./WorkspaceTools";
import BrandQuickStart from "./BrandQuickStart";
import BrandEditor from "./BrandEditor";
import CampaignOverview from "./CampaignOverview";
import GenerationStudio from "./GenerationStudio";
import AdvancedStudio from "./AdvancedStudio";
import { advancedTools } from "@/lib/brands/advanced-tools";
import { profileSchema } from "@/lib/brands/fal-contract";
import { memberStudioPricing } from "@/lib/brands/fal-registry";
import AdRadar from "./AdRadar";
const menu = [
  ["dashboard", "Overview"],
  ["intelligence/ads", "AdRadar"],
  ["intelligence/competitors", "Competitors"],
  ["intelligence/saved", "Saved ads"],
  ["products", "Products"],
  ["brand-kit", "Brand kit"],
  ["assets", "Asset library"],
  ["campaigns", "Campaign Builder"],
  ["studio/photography", "Photography"],
  ["studio/image-ads", "Image ads"],
  ["studio/video-ads", "Video ads"],
  ["studio/carousel-ads", "Carousel ads"],
  ["studio/talking-ads", "Talking ads"],
  ["studio/brand-models", "Brand models"],
  ["studio/outfit-photos", "Outfit photography"],
  ["studio/media-tools", "Media tools"],
  ["billing", "Billing"],
  ["settings", "Settings"],
] as const;
export function privateBrandRoute(path: string) {
  return (
    menu.some(([p]) => p === path) ||
    ["intelligence", "studio"].includes(path) ||
    /^intelligence\/ads\/[a-zA-Z0-9_-]{1,120}$/.test(path)
  );
}
type Query = Record<string, string | string[] | undefined>;
type Membership = {
  workspace_id: string;
  role: "owner" | "editor" | "viewer";
  brand_workspaces: { name: string };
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
  const retained = new URLSearchParams();
  for (const k of [
    "workspace",
    "plan",
    "campaign",
    "source",
    "tool",
    "product",
    "model",
    "reference",
    "ad",
    "adId",
    "platform",
    "q",
    "country",
  ])
    if (get(k)) retained.set(k, get(k).slice(0, 120));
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
          Account access is awaiting configuration. You can explore the editor
          and download a sample campaign in the public demo.
        </p>
        <Link className="brand-primary" href="/brands/demo">
          Open the demo
        </Link>
      </section>
    );
  }
  const db = adminDb(),
    members = await db
      .from("brand_members")
      .select("workspace_id,role,brand_workspaces!inner(name)")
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
      <section className="brand-wrap brand-intro">
        <h1>Your first brand workspace</h1>
        <WorkspaceTools
          workspace=""
          view="create"
          kit={defaultKit}
          products={[]}
          assets={[]}
          campaigns={[]}
          returnTo={target}
        />
      </section>
    );
  const membership = memberships.find((m) => m.workspace_id === id);
  if (!membership) notFound();
  const href = (p: string, more: Record<string, string> = {}) =>
    "/brands/" + p + "?" + new URLSearchParams({ workspace: id, ...more });
  const title = menu.find(([p]) => p === view)?.[1] || "Advertisement details";
  const streamOverview = view === "dashboard" && !get("campaign") && !get("source");
  const content = renderWorkspaceContent({ db, user, membership, memberships, view, get, href });
  return (
    <section className="brand-wrap">
      <div className="brand-ws">
        <aside>
          <Link href="/brands" className="brand-signature">
            WearBrief <i>for Brands</i>
          </Link>
          <p>{membership.brand_workspaces.name}</p>
          <nav aria-label="Business workspace">
            {menu.map(([p, l]) => (
              <Link
                key={p}
                href={href(p)}
                aria-current={p === view ? "page" : undefined}
              >
                {l}
              </Link>
            ))}
          </nav>
          <Link className="brand-plain" href="/account">
            Personal account
          </Link>
        </aside>
        <div className="brand-work">
          <header>
            <p className="brand-kicker">{membership.brand_workspaces.name}</p>
            <h1>{title}</h1>
          </header>
          {view === "dashboard" && (
            <div className="brand-toolbar">
              <Link className="brand-primary" href={href("campaigns")}>
                Create a campaign
              </Link>
              <Link href={href("studio/image-ads")}>Create an image ad</Link>
              <Link href={href("studio/photography")}>
                Create product photography
              </Link>
              <Link href={href("intelligence/ads")}>
                Research competitor ads
              </Link>
              <Link href={href("studio/talking-ads")}>Make a talking ad</Link>
              <Link href={href("studio/brand-models")}>Create a brand model</Link>
              <Link href={href("studio/outfit-photos")}>Style an outfit</Link>
              <Link href={href("studio/media-tools")}>Edit photos and videos</Link>
            </div>
          )}
          {streamOverview ? (
            <Suspense fallback={<p role="status">Loading workspace activity…</p>}>
              {content}
            </Suspense>
          ) : await content}
        </div>
      </div>
    </section>
  );
}

async function renderWorkspaceContent({
  db, user, membership, memberships, view, get, href,
}: {
  db: ReturnType<typeof adminDb>;
  user: Awaited<ReturnType<typeof requireUser>>;
  membership: Membership;
  memberships: Membership[];
  view: string;
  get: (key: string) => string;
  href: (path: string, more?: Record<string, string>) => string;
}) {
  const { workspace_id: id, role, brand_workspaces: workspace } = membership;
  const checkout = brandCheckoutAvailability(user.id);
  const pageSize = 36;
  const page = Math.min(
    10000,
    Math.max(1, Number.parseInt(get("page"), 10) || 1),
  );
  const start = (page - 1) * pageSize;
  const inStudio = view.startsWith("studio/");
  const selectedId = get("campaign");
  const sourceId = get("source");
  const modelId = get("model");
  const toolsForPage = advancedTools.filter(tool => tool.path === view);
  const requestedTool = get("tool") === "upscale" ? "video-upscale" : get("tool");
  const activeTool = toolsForPage.find(tool => tool.key === requestedTool) ?? toolsForPage[0];
  if (activeTool && requestedTool && activeTool.key !== requestedTool) notFound();
  const requestedProduct = activeTool && activeTool.key !== "brand-model" ? get("product") : "";
  if (requestedProduct && !z.uuid().safeParse(requestedProduct).success) notFound();
  if (modelId && (view !== "studio/photography" || !z.uuid().safeParse(modelId).success)) notFound();
  const overview = view === "campaigns" && !!selectedId;
  if (sourceId && (!selectedId || !inStudio || !z.uuid().safeParse(sourceId).success)) notFound();
  if (selectedId && !z.uuid().safeParse(selectedId).success) notFound();
  const campaignQuery = db
    .from("brand_campaigns")
    .select("*", { count: "exact" })
    .eq("workspace_id", id);
  const [wallet, k, p, a, c, j, s] = await Promise.all([
    readBrandWallet(id, user),
    db.from("brand_kits").select("data").eq("workspace_id", id).maybeSingle(),
    db
      .from("brand_products")
      .select("*", { count: "exact" })
      .eq("workspace_id", id)
      .order("created_at", { ascending: false })
      .range(
        view === "products" ? start : 0,
        view === "products"
          ? start + pageSize - 1
          : inStudio || view === "campaigns"
            ? 999
            : 5,
      ),
    db
      .from("brand_assets")
      .select("id,name,kind,approved,mime,metadata", { count: "exact" })
      .eq("workspace_id", id)
      .order("created_at", { ascending: false })
      .range(
        view === "assets" ? start : 0,
        view === "assets"
          ? start + pageSize - 1
          : inStudio || view === "products" || view === "brand-kit"
            ? 999
            : 5,
      ),
    (selectedId ? campaignQuery.eq("id", selectedId) : campaignQuery)
      .order("updated_at", { ascending: false })
      .range(
        view === "campaigns" && !overview ? start : 0,
        view === "campaigns" && !overview ? start + pageSize - 1 : 5,
      ),
    db
      .from("brand_jobs")
      .select("id,operation,state,created_at")
      .eq("workspace_id", id)
      .order("created_at", { ascending: false })
      .limit(12),
    db
      .from("brand_ad_references")
      .select("id,ad", { count: "exact" })
      .eq("workspace_id", id)
      .eq("saved", true)
      .order("created_at", { ascending: false })
      .limit(3),
  ]);
  if ([k, p, a, c, j, s].some((r) => r.error))
    throw new Error(
      "Your workspace could not be loaded. Check the business migrations.",
    );
  const kit = { ...defaultKit, name: workspace.name, ...k.data?.data } as Kit,
    products = (p.data || []) as Product[],
    assets = (a.data || []) as Asset[],
    campaigns = (c.data || []) as Campaign[];
  const campaign =
    campaigns.find((c) => c.id === get("campaign")) ||
    (!selectedId && !activeTool ? campaigns[0] : null);
  if (get("campaign") && !campaign) notFound();
  if (requestedProduct && campaign && requestedProduct !== campaign.product_id) notFound();
  const productKey = campaign?.product_id || requestedProduct;
  let product = products.find((p) => p.id === productKey);
  if ((inStudio || overview) && productKey && !product) {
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
        (selected.metadata.campaignId && selected.metadata.campaignId !== selectedId)) notFound();
    } else if (!isCampaignPhoto(selected, product, selectedId)) notFound();
  }
  if (modelId) {
    const model = await getAsset(modelId);
    if (!model?.approved || (model.kind !== "model" && !(model.kind === "image" &&
      model.metadata?.syntheticModel === true && profileSchema.safeParse(model.metadata.modelProfile).success))) notFound();
  }
  const listCount =
    view === "products"
      ? p.count
      : view === "assets"
        ? a.count
        : view === "campaigns"
          ? c.count
          : 0;
  const reference = get("reference");
  const direction =
    view === "campaigns" &&
    (wallet.plan === "pro" || wallet.plan === "max") &&
    z.uuid().safeParse(reference).success
      ? await getRadarBrief(id, reference)
      : null;
  const extended = wallet.plan === "pro" || wallet.plan === "max";
  const kind = view === "studio/carousel-ads" ? "carousel" : "image";
  const editing = view === "studio/image-ads" || view === "studio/carousel-ads";
  const canOpenEditor = editing && (kind === "image" || extended);
  const slot = canOpenEditor && product && campaign ? await readDesignSlot(db, id, campaign.id, kind) : null;
  const legacy = campaign?.design;
  const legacyKind = slot && legacy ? designKind(legacy) : null;
  const conflict = slot && !slot.separateFormats && legacyKind !== kind ? legacyKind : null;
  const existingDesign = slot?.version?.design ?? (legacyKind === kind ? legacy : null);
  const baseDesign = slot && product && campaign && !conflict
    ? existingDesign ?? (kind === "carousel" && legacy?.cards.length === 1
        ? legacy : firstDesign(kit, product, campaign.brief))
    : null;
  const openingDesign = baseDesign && product ? designFromPhoto(
    kind === "carousel" ? carouselDesign(baseDesign, product) : baseDesign,
    sourceId,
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
        workspace={id}
        view={view}
        kit={kit}
        products={products}
        assets={assets}
        campaigns={campaigns}
        direction={direction?.direction}
        experiments={direction?.experiments}
        extended={extended}
      />
    );
  const campaignList = (
    <ul className="brand-lines">
      {campaigns.slice(0, 6).map((c) => (
        <li key={c.id}>
          <Link href={href("campaigns", { campaign: c.id })}>
            {c.name}
          </Link>
          <span>{c.approved ? "Approved" : "Draft"}</span>
        </li>
      ))}
    </ul>
  );
  const profileFields = [
    ["Brand name", kit.name],
    ["Business type", kit.businessType],
    ["Website", kit.website],
    ["Brand voice", kit.voice],
    ["Audience", kit.audience],
    ["Logo", kit.logo_id],
    ["Preferred platforms", kit.platforms.length],
  ] as const;
  const profileCount = profileFields.filter(([, value]) => !!value).length;
  const canEdit = role === "owner" || role === "editor";
  const setup =
    canEdit && !products.length ? (
      <BrandQuickStart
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
      {view === "dashboard" ? (
        <>
          {setup}
          <div className="brand-stats">
            {[
              ...(wallet.complimentary ? [["Complimentary", "Admin testing"]] : [
                [wallet.generation, "Generation credits"],
                [wallet.research, "Research credits"],
              ]),
              [p.count, "Products"],
              [s.count, "Saved ads"],
            ].map(([n, l]) => (
              <div key={l}>
                <strong>{n}</strong>
                <span>{l}</span>
              </div>
            ))}
          </div>
          <section className="brand-form">
            <h2>Brand profile</h2>
            <p>
              {profileCount} of {profileFields.length} details saved
              {kit.businessType ? " · " + kit.businessType : ""}.
            </p>
            <Link href={href("brand-kit")}>Edit brand details</Link> ·{" "}
            <Link href="/brands/demo">Try the example campaign</Link>
          </section>
          <section className="brand-form">
            <h2>Recent campaigns</h2>
            {campaigns.length ? (
              campaignList
            ) : (
              <p>
                Save a product and create a brief to start your first
                campaign.
              </p>
            )}
            <h2>Recent assets</h2>
            {assets.length ? (
              <div className="brand-tiles">
                {assets.slice(0, 4).map((asset) => (
                  <Link key={asset.id} href={href("assets")}>
                    {asset.name} · {asset.kind}
                  </Link>
                ))}
              </div>
            ) : (
              <p>
                <Link href={href("assets")}>
                  Upload a garment photograph or logo.
                </Link>
              </p>
            )}
            <h2>Saved advertisements</h2>
            {s.data?.length ? (
              s.data.map((ad) => (
                <p key={ad.id}>
                  <Link href={href("intelligence/saved")}>
                    {String(ad.ad?.advertiser || "Saved reference")}
                  </Link>
                </p>
              ))
            ) : (
              <p>
                Save a reference in AdRadar to revisit its creative
                direction.
              </p>
            )}
            <h2>Generation and research history</h2>
            {j.data?.length ? (
              <ul className="brand-lines">
                {j.data.map((job) => (
                  <li key={job.id}>
                    <span>{job.operation}</span>
                    <span>{job.state}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p>Your first research or generation job will appear here.</p>
            )}
          </section>
        </>
      ) : null}
      {view.startsWith("intelligence") && (
        <AdRadar
          complimentary={wallet.complimentary}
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
      {overview && campaign && product && (
        <CampaignOverview workspace={id} campaign={campaign} product={product}
          canEdit={canEdit} canExport={extended && canEdit} />
      )}
      {listCount != null && (listCount > pageSize || page > 1) && (
        <nav aria-label="Library pages" className="brand-toolbar">
          {page > 1 && (
            <Link href={href(view, { page: String(page - 1) })}>
              Previous page
            </Link>
          )}
          <span>
            Page {page} of {Math.max(1, Math.ceil(listCount / pageSize))}
          </span>
          {page * pageSize < listCount && (
            <Link href={href(view, { page: String(page + 1) })}>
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
      {activeTool && <>
        {activeTool.key !== "brand-model" && <div className="brand-toolbar">
          {campaign ? <Link href={href("campaigns", { campaign: campaign.id })}>{campaign.name} · Overview and downloads</Link> :
            <Link href={href("campaigns")}>Choose a campaign to keep its outputs together</Link>}
        </div>}
        <AdvancedStudio workspaceId={id} products={products} assets={assets} initialTool={activeTool.key}
          canEdit={canEdit} campaignId={selectedId || undefined} initialProductId={product?.id} initialSourceId={sourceId || undefined}
          pricing={memberStudioPricing(process.env, role, wallet)} />
      </>}
      {!setup &&
        (view === "studio/photography" || view === "studio/video-ads") && (
          <GenerationStudio
            key={[id, view, selectedId, sourceId, modelId].join("/")}
            workspaceId={id}
            products={products}
            assets={assets}
            mode={view.endsWith("video-ads") ? "video" : "photography"}
            allowBatch={wallet.plan === "max"}
            campaignId={get("campaign") ? campaign?.id : undefined}
            initialStyle={
              (get("campaign") ? campaign?.brief.style : "") ||
              kit.photography
            }
            initialProductId={
              get("campaign") ? campaign?.product_id : undefined
            }
            initialSourceId={sourceId || undefined}
            initialModelId={modelId || undefined}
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
              complimentary={wallet.complimentary}
              key={[campaign.id, view, sourceId].join("/")}
              workspace={id}
              campaign={campaign.id}
              name={campaign.name}
              initial={openingDesign!}
              brief={campaign.brief}
              assets={assets}
              revision={campaign.revision}
              approvedRevision={slot?.version?.revision ?? campaign.revision}
              approved={Boolean((slot?.version?.approved ?? campaign.approved) && openingDesign === existingDesign)}
              packageAvailable={slot?.separateFormats}
              canExport={Boolean(wallet.plan)}
              extended={extended}
              aiCopy={
                Boolean(wallet.plan) &&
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
      {view === "billing" && (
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
