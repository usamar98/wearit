import { z } from "zod";
import { createHash } from "node:crypto";
import { parse } from "csv-parse/sync";
import {
  adminDb,
  PlatformError,
  requireUser,
  verifyOrigin,
} from "@/lib/platform/server";
import {
  brandError,
  limitBrandWrite,
  readBrandJson,
  requireBrandWriter,
} from "@/lib/brands/server";
import {
  briefSchema,
  defaultBrief,
  defaultKit,
  designSchema,
  isCampaignPhoto,
  kitSchema,
  productSchema,
  type Kit,
} from "@/lib/brands/content";
import { readMemberWallet } from "@/lib/brands/credits";
import { brandBillingLive } from "@/lib/brands/billing-mode";
import { campaignDeskSchema } from "@/lib/brands/campaign-desk-options";
import { profileSchema } from "@/lib/brands/fal-contract";
import { designKind, formatConflictMessage, readDesignSlot, readLegacyDesign } from "@/lib/brands/design-storage";

const newBrief = briefSchema.omit({ sourceAssetId: true, researchReferences: true });
const command = z.discriminatedUnion("action", [
  z.object({ action: z.literal("ensureFirstWorkspace") }),
  z.object({
    action: z.literal("export"),
    workspace: z.uuid(),
    id: z.uuid(),
    revision: z.int().nonnegative(),
    format: z.enum(["png", "jpeg", "zip"]),
    kind: z.enum(["image", "carousel"]).optional(),
    variant: z.number().int().min(1).max(12).optional(),
  }),
  z.object({ action: z.literal("campaignFromPhoto"), workspace: z.uuid(), asset: z.uuid() }),
  z.object({
    action: z.literal("deskCampaign"), workspace: z.uuid(), campaign: z.uuid(), product: z.uuid(), asset: z.uuid(),
    name: z.string().trim().min(1).max(120), existingProduct: z.boolean(),
    brief: newBrief.extend({ desk: campaignDeskSchema }),
  }),
  z.object({ action: z.literal("selectCampaignPhoto"), workspace: z.uuid(), campaign: z.uuid(), asset: z.uuid() }),
  z.object({ action: z.literal("attachProductPhoto"), workspace: z.uuid(), campaign: z.uuid(), asset: z.uuid() }),
  z.object({ action: z.literal("attachResearch"), workspace: z.uuid(), campaign: z.uuid(), reference: z.uuid() }),
  z.object({
    action: z.literal("create"),
    name: z.string().trim().min(1).max(100),
    onboarding: z
      .object({
        key: z.uuid(),
        businessType: kitSchema.shape.businessType,
        output: kitSchema.shape.firstOutput.unwrap(),
      })
      .optional(),
  }),
  z.object({
    action: z.literal("firstCampaign"),
    workspace: z.uuid(),
    campaign: z.uuid(),
    product: z.uuid(),
    asset: z.uuid(),
    name: z.string().trim().min(1).max(120),
    brief: newBrief,
  }),
  z.object({ action: z.literal("kit"), workspace: z.uuid(), data: kitSchema }),
  z.object({
    action: z.literal("product"),
    workspace: z.uuid(),
    id: z.uuid(),
    data: productSchema,
  }),
  z.object({
    action: z.literal("csv"),
    workspace: z.uuid(),
    id: z.uuid(),
    csv: z.string().min(1).max(120000),
  }),
  z.object({
    action: z.literal("campaign"),
    workspace: z.uuid(),
    id: z.uuid(),
    name: z.string().trim().min(1).max(140),
    product: z.uuid(),
    brief: newBrief,
  }),
  z.object({
    action: z.literal("design"),
    workspace: z.uuid(),
    id: z.uuid(),
    revision: z.number().int().nonnegative(),
    approved: z.boolean(),
    variant: z.number().int().min(1).max(12).optional(),
    label: z.string().trim().min(1).max(80).optional(),
    design: designSchema,
  }),
]);
function csvProducts(csv: string) {
  let rows: Record<string, string>[];
  try {
    rows = parse(csv, {
      columns: true,
      bom: true,
      trim: true,
      skip_empty_lines: true,
      max_record_size: 8000,
    });
  } catch {
    throw new PlatformError(
      400,
      "Check your CSV headers, quotes and column counts.",
    );
  }
  if (!rows.length || rows.length > 200)
    throw new PlatformError(400, "Import between 1 and 200 products at once.");
  return rows.map((row) =>
    productSchema.parse({
      ...row,
      asset_id: null,
      price_cents: row.price
        ? /^\d+(\.\d{1,2})?$/.test(row.price)
          ? Math.round(Number(row.price) * 100)
          : NaN
        : null,
      currency: row.currency || "USD",
    }),
  );
}
function rowId(key: string, i: number) {
  const hex = createHash("sha256")
    .update(key + ":" + i)
    .digest("hex");
  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    "4" + hex.slice(13, 16),
    "a" + hex.slice(17, 20),
    hex.slice(20, 32),
  ].join("-");
}
export async function POST(req: Request) {
  try {
    verifyOrigin(req);
    const input = command.parse(await readBrandJson(req));
    if (!["ensureFirstWorkspace", "deskCampaign", "selectCampaignPhoto"].includes(input.action) ||
      (input.action === "deskCampaign" && input.brief.desk.format !== "photography")) {
      throw new PlatformError(410, "This workspace action has been retired.");
    }
    if (input.action === "ensureFirstWorkspace") {
      const user = await requireUser();
      const db = adminDb();
      const member = await db.from("brand_members").select("workspace_id,role")
        .eq("user_id", user.id).order("workspace_id").limit(1).maybeSingle();
      if (member.error) throw new PlatformError(503, "Your workspace could not be loaded.");
      if (member.data) {
        if (member.data.role === "viewer") throw new PlatformError(403, "This workspace is read-only.");
        return Response.json({ id: member.data.workspace_id });
      }
      // The onboarding RPC locks by owner and reuses this key across tabs and retries.
      const created = await db.rpc("brand_onboard_workspace", {
        p_user: user.id, p_key: user.id, p_name: "My studio", p_business_type: null,
        p_output: "Product photography", p_live: brandBillingLive(),
      });
      if (created.error) throw new PlatformError(409, "Your studio could not be opened. Please try again.");
      return Response.json({ id: created.data });
    }
    if (input.action === "create") {
      const user = await requireUser();
      const db = adminDb();
      const created = input.onboarding
        ? await db.rpc("brand_onboard_workspace", {
            p_name: input.name,
            p_user: user.id,
            p_key: input.onboarding.key,
            p_business_type: input.onboarding.businessType || null,
            p_output: input.onboarding.output,
            p_live: brandBillingLive(),
          })
        : await db.rpc("brand_create_workspace", {
            p_name: input.name,
            p_user: user.id,
            ...(brandBillingLive() ? { p_live: true } : {}),
          });
      if (created.error)
        throw new PlatformError(
          409,
          "Workspace creation is unavailable. Check your workspace allowance.",
        );
      return Response.json({ id: created.data });
    }
    const { db, user, workspace, role } = await requireBrandWriter(input.workspace);
    const workspaceId = input.workspace;
    await limitBrandWrite(db, input.workspace, user.id);
    if (input.action === "attachResearch") {
      const [campaign, reference] = await Promise.all([
        db.from("brand_campaigns").select("brief,updated_at")
          .eq("workspace_id", workspaceId).eq("id", input.campaign).maybeSingle(),
        db.from("brand_ad_references").select("id,ad")
          .eq("workspace_id", workspaceId).eq("id", input.reference).eq("saved", true).maybeSingle(),
      ]);
      if (campaign.error || reference.error) throw campaign.error || reference.error;
      if (!campaign.data || !reference.data) throw new PlatformError(404, "Choose a saved reference and campaign from this workspace.");
      const brief = campaign.data.brief;
      const references = briefSchema.shape.researchReferences.parse(brief.researchReferences) ?? [];
      if (!references.some(ref => ref.id === input.reference)) {
        if (references.length >= 24) throw new PlatformError(409, "This campaign already has 24 research references.");
        const ad = reference.data.ad;
        const researchReferences = briefSchema.shape.researchReferences.parse([
          ...references, { id: input.reference, platform: ad.platform, adId: ad.id, advertiser: (ad.advertiser || "").slice(0, 200) },
        ]);
        const saved = await db.from("brand_campaigns").update({ brief: { ...brief, researchReferences }, updated_at: new Date().toISOString() })
          .eq("workspace_id", workspaceId).eq("id", input.campaign).eq("updated_at", campaign.data.updated_at)
          .select("id").maybeSingle();
        if (saved.error) throw saved.error;
        if (!saved.data) throw new PlatformError(409, "The campaign changed. Try adding this reference again.");
      }
      return Response.json({ id: input.campaign });
    }
    if (input.action === "attachProductPhoto") {
      await allowedAsset(input.asset, ["product"], true);
      const campaign = await db.from("brand_campaigns").select("product_id")
        .eq("workspace_id", workspaceId).eq("id", input.campaign).maybeSingle();
      if (campaign.error) throw campaign.error;
      if (!campaign.data?.product_id) throw new PlatformError(404, "Choose a campaign in this workspace.");
      const product = await db.from("brand_products").select("asset_id")
        .eq("workspace_id", workspaceId).eq("id", campaign.data.product_id).maybeSingle();
      if (product.error) throw product.error;
      if (product.data?.asset_id === input.asset) return Response.json({ id: input.campaign });
      const changed = await db.from("brand_products").update({ asset_id: input.asset })
        .eq("workspace_id", workspaceId).eq("id", campaign.data.product_id).is("asset_id", null).select("id").maybeSingle();
      if (changed.error) throw changed.error;
      if (!changed.data) throw new PlatformError(409, "This product already has a photograph. Reload the campaign.");
      return Response.json({ id: input.campaign });
    }
    if (input.action === "selectCampaignPhoto") {
      const [campaignRow, assetRow] = await Promise.all([
        db.from("brand_campaigns").select("brief,updated_at,product:brand_products(id,asset_id)")
          .eq("workspace_id", workspaceId).eq("id", input.campaign).maybeSingle(),
        db.from("brand_assets").select("id,name,kind,approved,mime,metadata")
          .eq("workspace_id", workspaceId).eq("id", input.asset).maybeSingle(),
      ]);
      if (campaignRow.error || assetRow.error) throw campaignRow.error || assetRow.error;
      const campaign = campaignRow.data as unknown as {
        brief: Record<string, unknown>; updated_at: string; product: {id: string; asset_id: string | null};
      } | null;
      if (!campaign?.product) throw new PlatformError(404, "Campaign unavailable.");
      if (!assetRow.data || !isCampaignPhoto(assetRow.data, campaign.product, input.campaign))
        throw new PlatformError(409, "Choose an approved photo of this campaign’s product.");
      if (campaign.brief.sourceAssetId !== input.asset) {
        const saved = await db.from("brand_campaigns").update({
          brief: { ...campaign.brief, sourceAssetId: input.asset }, updated_at: new Date().toISOString(),
        }).eq("workspace_id", workspaceId).eq("id", input.campaign)
          .eq("updated_at", campaign.updated_at).select("id").maybeSingle();
        if (saved.error) throw saved.error;
        if (!saved.data) throw new PlatformError(409, "The campaign changed. Refresh it and choose the photo again.");
      }
      return Response.json({ id: input.campaign, source: input.asset });
    }
    if (input.action === "campaignFromPhoto") {
      const original = await db.from("brand_assets").select("id,name,kind,approved,mime,metadata")
        .eq("workspace_id", workspaceId).eq("id", input.asset).maybeSingle();
      if (original.error) throw original.error;
      const photo = original.data;
      if (!photo?.approved || !["product", "image", "design"].includes(photo.kind) || !photo.mime.startsWith("image/"))
        throw new PlatformError(409, "Choose an approved product photograph.");
      const linkedProduct = photo.metadata?.productId;
      if (photo.kind !== "product" && !z.uuid().safeParse(linkedProduct).success)
        throw new PlatformError(409, "The photograph needs a product before it can start a campaign.");
      const productQuery = db.from("brand_products").select("id,name,price_cents,currency")
        .eq("workspace_id", workspaceId);
      const [productRow, kitRow] = await Promise.all([
        (photo.kind === "product" ? productQuery.eq("asset_id", photo.id) : productQuery.eq("id", linkedProduct))
          .order("created_at").order("id").limit(1).maybeSingle(),
        db.from("brand_kits").select("data").eq("workspace_id", workspaceId).maybeSingle(),
      ]);
      if (productRow.error || kitRow.error) throw productRow.error || kitRow.error;
      const product = productRow.data;
      if (photo.kind !== "product" && !product) throw new PlatformError(409, "The source product is unavailable.");
      const sourceCampaign = photo.metadata?.campaignId;
      if (sourceCampaign) {
        if (!product) throw new PlatformError(409, "The original product is unavailable.");
        const row = await db.from("brand_campaigns").select("id").eq("workspace_id", workspaceId)
          .eq("product_id", product.id).eq("id", sourceCampaign).maybeSingle();
        if (row.error) throw row.error;
        if (!row.data) throw new PlatformError(409, "The original campaign is unavailable.");
        return Response.json({ id: row.data.id });
      }
      // Repeated clicks and different output choices for the same standalone photo share one draft.
      const id = rowId(workspaceId + "/photo/" + photo.id, 0);
      const kit: Kit = { ...defaultKit, ...kitRow.data?.data };
      const brief = {
        ...defaultBrief, sourceAssetId: photo.id, platform: kit.platforms[0] || defaultBrief.platform,
        style: kit.photography || defaultBrief.style, voice: kit.voice, audience: kit.audience, cta: kit.cta || defaultBrief.cta,
        price: product?.price_cents != null ? (product.price_cents / 100).toFixed(2) + " " + product.currency : "",
      };
      if (!product) {
        const started = await db.rpc("brand_start_campaign", {
          p_workspace: workspaceId, p_user: user.id, p_campaign: id, p_product: rowId(id, 1),
          p_asset: photo.id, p_name: photo.name.slice(0, 120), p_brief: brief,
        });
        if (started.error) throw started.error;
      } else {
        const saved = await db.from("brand_campaigns").upsert({
          id, workspace_id: workspaceId, product_id: product.id,
          name: (product.name + " campaign").slice(0, 140), brief,
        }, { onConflict: "id", ignoreDuplicates: true });
        if (saved.error) throw saved.error;
      }
      return Response.json({ id });
    }
    if ("brief" in input && input.brief.desk?.modelId) {
      const { data, error } = await db.from("brand_assets").select("kind,approved,metadata")
        .eq("workspace_id", workspaceId).eq("id", input.brief.desk.modelId).maybeSingle();
      if (error) throw error;
      if (!data?.approved || (data.kind !== "model" && !(data.kind === "image" &&
        data.metadata?.syntheticModel === true && profileSchema.safeParse(data.metadata.modelProfile).success))) {
        throw new PlatformError(400, "Choose an approved model from this workspace.");
      }
    }
    if (input.action === "deskCampaign" && input.existingProduct) {
      await allowedAsset(input.asset, ["product"], true);
      const product = await db.from("brand_products").select("id,name,asset_id")
        .eq("workspace_id", workspaceId).eq("id", input.product).maybeSingle();
      if (product.error) throw product.error;
      if (!product.data || product.data.asset_id !== input.asset)
        throw new PlatformError(409, "Choose a saved product with its current photograph.");
      const saved = await db.from("brand_campaigns").upsert({
        id: input.campaign, workspace_id: workspaceId, product_id: input.product,
        name: product.data.name + " campaign", brief: input.brief,
      }, { onConflict: "id", ignoreDuplicates: true });
      if (saved.error) throw saved.error;
      const confirmed = await db.from("brand_campaigns").select("id").eq("workspace_id", workspaceId)
        .eq("product_id", input.product).eq("id", input.campaign).maybeSingle();
      if (confirmed.error) throw confirmed.error;
      if (!confirmed.data) throw new PlatformError(409, "Choose this product again to start a new draft.");
      return Response.json({ id: confirmed.data.id });
    }
    if (input.action === "firstCampaign" || input.action === "deskCampaign") {
      const result = await db.rpc("brand_start_campaign", {
        p_workspace: workspaceId,
        p_user: user.id,
        p_campaign: input.campaign,
        p_product: input.product,
        p_asset: input.asset,
        p_name: input.name,
        p_brief: input.brief,
      });
      if (result.error)
        throw new PlatformError(
          409,
          "Could not save this draft. Choose a product photograph in this workspace and retry.",
        );
      return Response.json({ id: result.data });
    }
    async function allowedAsset(id: string, kinds: string[], approved = false) {
      const { data, error } = await db
        .from("brand_assets")
        .select("kind,approved")
        .eq("workspace_id", workspaceId)
        .eq("id", id)
        .maybeSingle();
      if (
        error ||
        !data ||
        !kinds.includes(data.kind) ||
        (approved && !data.approved)
      )
        throw new PlatformError(
          400,
          "Select an eligible asset from this workspace.",
        );
    }
    if (input.action === "export") {
      const wallet = await readMemberWallet(workspace.owner_id, role, user);
      if (!wallet.plan || (input.format === "zip" && wallet.plan === "starter"))
        throw new PlatformError(
          403,
          "This export requires active studio access with the selected format.",
        );
      if ((input.variant ?? 1)>1 && !input.kind) throw new PlatformError(400,"Choose a variant format.");
      const slot = input.kind ? await readDesignSlot(db, workspaceId, input.id, input.kind,input.variant) : null;
      const version = slot?.separateFormats ? slot.version : await readLegacyDesign(db, workspaceId, input.id);
      if (
        !version?.approved || !version.design ||
        version.revision !== input.revision ||
        (input.kind && designKind(version.design) !== input.kind)
      )
        throw new PlatformError(
          409,
          "Reload and approve the current campaign before exporting.",
        );
      if (
        version.design.cards.length > 1 &&
        wallet.plan === "starter"
      )
        throw new PlatformError(
          403,
          "Carousel exports require studio access with carousel tools.",
        );
      return Response.json({ approved: true });
    }
    if (input.action === "kit") {
      if (input.data.logo_id) await allowedAsset(input.data.logo_id, ["logo"]);
      const { error } = await db.from("brand_kits").upsert({
        workspace_id: input.workspace,
        data: input.data,
        logo_id: input.data.logo_id,
      });
      if (error) throw error;
    } else if (input.action === "product" || input.action === "csv") {
      const products =
        input.action === "product" ? [input.data] : csvProducts(input.csv);
      if (input.action === "product" && input.data.asset_id)
        await allowedAsset(input.data.asset_id, ["product"]);
      const batchKey =
        input.action === "csv"
          ? createHash("sha256")
              .update(workspaceId)
              .update(input.csv)
              .digest("hex")
          : input.id;
      const rows = products.map((p, i) => ({
        ...p,
        id: input.action === "product" ? input.id : rowId(batchKey, i),
        workspace_id: input.workspace,
      }));
      // Scope edits separately. A client-supplied ID must never upsert across tenants.
      if (input.action === "product") {
        const { data, error } = await db
          .from("brand_products")
          .update(input.data)
          .eq("workspace_id", input.workspace)
          .eq("id", input.id)
          .select("id");
        if (error) throw error;
        if (!data.length) {
          const saved = await db.from("brand_products").insert(rows);
          if (saved.error) throw saved.error;
        }
      } else {
        const saved = await db
          .from("brand_products")
          .upsert(rows, { onConflict: "id", ignoreDuplicates: true });
        if (saved.error) throw saved.error;
      }
      return Response.json({ id: input.id, count: rows.length });
    } else if (input.action === "campaign") {
      const { error } = await db.from("brand_campaigns").insert({
        id: input.id,
        workspace_id: input.workspace,
        name: input.name,
        product_id: input.product,
        brief: input.brief,
      });
      if (error)
        throw new PlatformError(
          409,
          "Choose a product from this workspace and try again.",
        );
      return Response.json({ id: input.id });
    } else {
      const design = input.design;
      if (design.cards.length === 2)
        throw new PlatformError(
          400,
          "A carousel requires at least three cards.",
        );
      if (input.approved || design.cards.length > 1 || design.videoIds.length) {
        const wallet = await readMemberWallet(workspace.owner_id, role, user);
        if (input.approved && !wallet.plan)
          throw new PlatformError(
            403,
            "Active studio access is required to approve a private campaign for export.",
          );
        if (
          (design.cards.length > 1 || design.videoIds.length) &&
          wallet.plan !== "pro" &&
          wallet.plan !== "max"
        )
          throw new PlatformError(
            403,
            "This campaign export requires studio access with carousel and video tools.",
          );
      }
      const sources = [
        ...new Set(
          design.cards
            .map((c) => c.photo)
            .filter((id): id is string => Boolean(id)),
        ),
      ];
      await Promise.all(
        sources.map((id) =>
          allowedAsset(
            z.uuid().parse(id),
            ["product", "image", "design"],
            input.approved,
          ),
        ),
      );
      if (design.logo)
        await allowedAsset(design.logo, ["logo"], input.approved);
      await Promise.all(
        [...new Set(design.videoIds)].map((id) =>
          allowedAsset(id, ["video"], true),
        ),
      );
      if (input.approved && design.cards.some((c) => !c.photo))
        throw new PlatformError(
          400,
          "Choose an approved source photograph for every card.",
        );
      const kind = designKind(design);
      const variant = input.variant ?? 1;
      const storage = await readDesignSlot(db, workspaceId, input.id, kind, variant);
      if (!storage.separateFormats) {
        const previous = await readLegacyDesign(db, workspaceId, input.id);
        // The save RPC compares this revision again under the database lock.
        if (previous.revision !== input.revision)
          throw new PlatformError(409, "Another version was saved. Reload the campaign before making further edits.");
        if (previous.design && designKind(previous.design) !== kind)
          throw new PlatformError(409, formatConflictMessage(designKind(previous.design)));
      }
      const { data, error } = await db.rpc(variant===1 ? "brand_save_design" : "brand_save_design_variant", {
        ...(variant>1?{p_variant:variant,p_label:input.label ?? (kind==="carousel"?"Carousel ":"Image ad ")+variant}:{}),
        p_workspace: input.workspace,
        p_campaign: input.id,
        p_user: user.id,
        p_revision: input.revision,
        p_approved: input.approved,
        p_design: design,
      });
      if (error?.message === "Stale campaign revision")
        throw new PlatformError(
          409,
          "Another version was saved. Reload the campaign before making further edits.",
        );
      if (error?.message === "Editing access is required")
        throw new PlatformError(403, "Editing access is required.");
      if (
        error?.message === "Design asset unavailable" ||
        error?.message === "Invalid design references"
      )
        throw new PlatformError(
          409,
          "A selected asset changed. Reload the campaign and choose an available source.",
        );
      if (error) throw error;
      return Response.json({ revision: data });
    }
    return Response.json({ ok: true });
  } catch (error) {
    return brandError(error);
  }
}
