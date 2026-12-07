import { createHash } from "node:crypto";
import { z } from "zod";
import { adminDb, PlatformError } from "@/lib/platform/server";
import { reserveBrandJob, settleBrandJob } from "./credits";
import { requireBrandWorkspace } from "./server";
import {
  externalId,
  fashionCategories,
  object,
  originalRadarBrief,
  radarCountries,
  safeRadarUrl,
  worksheet,
} from "./radar";
import type {
  RadarAnalysis,
  RadarCompany,
  RadarDashboard,
  RadarObservation,
  RadarPage,
  RadarReference,
  RadarSnapshot,
  RadarWatch,
} from "./radar";
import {
  normalizeResponse,
  providerRequest,
  readRadarJson,
  researchSchema,
  type ProviderPage,
} from "./radar-provider";
import { interpretAd } from "./radar-ai";

type Context = Awaited<ReturnType<typeof requireBrandWorkspace>>;
const refFields = "id,ad,saved,collection,notes,analysis,created_at";
const hash = (s: string) => createHash("sha256").update(s).digest("hex");
function check(error: unknown) {
  if (error)
    throw new PlatformError(
      503,
      "Workspace research data is temporarily unavailable.",
    );
}
function cost(name: string) {
  const n = Number(process.env[name]);
  return n > 0 && Number.isSafeInteger(Math.ceil(n * 1_000_000)) ? n : 0;
}
export function radarSettings() {
  const open =
    process.env.ENABLE_ADRADAR === "true" &&
    process.env.BRAND_PROVIDER_PAUSED !== "true";
  const live =
    open &&
    !!process.env.SCRAPECREATORS_API_KEY &&
    !!cost("SCRAPECREATORS_MAX_REQUEST_USD") &&
    Number(process.env.SCRAPECREATORS_APPLICATION_BUDGET_USD) > 0;
  return {
    live,
    tiktok: live && process.env.ENABLE_ADRADAR_TIKTOK === "true",
    ai:
      open &&
      !!process.env.GEMINI_API_KEY &&
      !!process.env.GEMINI_MODEL &&
      !!cost("BRAND_ANALYSIS_MAX_REQUEST_USD") &&
      Number(process.env.GEMINI_BRAND_APPLICATION_BUDGET_USD) > 0,
  };
}
async function resolvePage(ctx: Context, id: string) {
  const r = await ctx.db
    .from("brand_radar_pages")
    .select("filter_hash,page")
    .eq("workspace_id", ctx.workspace.id)
    .eq("id", id)
    .maybeSingle();
  check(r.error);
  if (!r.data)
    throw new PlatformError(
      410,
      "This result page expired. Run the search again.",
    );
  return {
    hash: r.data.filter_hash as string,
    page: r.data.page as ProviderPage,
  };
}
async function companyProof(
  ctx: Context,
  id: string,
  proof: string,
): Promise<RadarCompany> {
  const { page } = await resolvePage(ctx, proof);
  const company = page.companies.find((c) => c.id === id);
  if (!company)
    throw new PlatformError(
      400,
      "Select an advertiser returned by this workspace's page search.",
    );
  return company;
}
async function refById(ctx: Context, id: string) {
  const r = await ctx.db
    .from("brand_ad_references")
    .select(refFields)
    .eq("workspace_id", ctx.workspace.id)
    .eq("id", id)
    .maybeSingle();
  check(r.error);
  if (!r.data)
    throw new PlatformError(
      404,
      "This reference is unavailable in this workspace.",
    );
  return r.data as RadarReference;
}
async function outputPage(
  ctx: Context,
  page: ProviderPage,
  id: string,
  cached: boolean,
): Promise<RadarPage> {
  const refs: RadarReference[] = [];
  for (let i = 0; i < page.ads.length; i += 60) {
    const batch = page.ads.slice(i, i + 60);
    const r = await ctx.db
      .from("brand_ad_references")
      .select(refFields)
      .eq("workspace_id", ctx.workspace.id)
      .eq("platform", batch[0].platform)
      .in(
        "external_id",
        batch.map((a) => a.id),
      );
    check(r.error);
    const byId = new Map((r.data as RadarReference[]).map((v) => [v.ad.id, v]));
    for (const ad of batch) {
      const ref = byId.get(ad.id);
      if (ref) refs.push(ref);
    }
  }
  return {
    refs,
    companies: page.companies,
    next: page.cursor ? id : null,
    hit: id,
    cached,
  };
}
export async function research(ctx: Context, raw: unknown, key: string) {
  const input = researchSchema.parse(raw);
  const w = ctx.workspace.id as string;
  const settings = radarSettings();
  if (input.mode === "refresh") {
    const row = await ctx.db
      .from("brand_competitors")
      .select("advertiser_id,country")
      .eq("workspace_id", w)
      .eq("id", input.watchId!)
      .maybeSingle();
    check(row.error);
    if (!row.data) throw new PlatformError(404, "Competitor unavailable.");
    input.id = row.data.advertiser_id;
    input.country = row.data.country;
    input.status = "ACTIVE";
    input.platform = "meta";
    // A watch always samples the first current page with the same filters.
    input.previous = undefined;
    input.start = undefined;
    input.end = undefined;
    input.language = undefined;
    input.media = "ALL";
  }
  if (input.mode === "advertiserAds")
    await companyProof(ctx, input.id!, input.proof!);
  if (input.mode === "detail") {
    const r = await ctx.db
      .from("brand_ad_references")
      .select("id")
      .eq("workspace_id", w)
      .eq("platform", input.platform)
      .eq("external_id", input.id!)
      .maybeSingle();
    check(r.error);
    if (!r.data)
      throw new PlatformError(
        404,
        "Select an ad already observed in this workspace.",
      );
  }
  const base = providerRequest(input);
  const fingerprint = hash(
    base.url +
      "|" +
      (input.mode === "refresh" ? input.watchId : "") +
      "|" +
      input.mode,
  );
  let cursor: string | null = null;
  if (input.previous) {
    const prev = await resolvePage(ctx, input.previous);
    if (prev.hash !== fingerprint || !prev.page.cursor)
      throw new PlatformError(
        400,
        "The result page belongs to different filters.",
      );
    cursor = prev.page.cursor;
  }
  const requestHash = hash(fingerprint + "|" + (cursor || ""));
  const cutoff = new Date(
    Date.now() - (input.mode === "refresh" ? 15 * 60000 : 6 * 3600000),
  ).toISOString();
  const cache = await ctx.db
    .from("brand_radar_pages")
    .select("id,page")
    .eq("workspace_id", w)
    .eq("request_hash", requestHash)
    .gt("retrieved_at", cutoff)
    .order("retrieved_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  check(cache.error);
  if (cache.data)
    return outputPage(
      ctx,
      cache.data.page as ProviderPage,
      cache.data.id,
      true,
    );
  if (!settings.live || (input.platform === "tiktok" && !settings.tiktok))
    throw new PlatformError(503, "This ad provider is awaiting configuration.");
  const request = providerRequest(input, cursor);
  const hold = await reserveBrandJob({
    workspaceId: w,
    userId: ctx.user.id,
    key,
    operation: "radar." + input.mode,
    provider: "scrapecreators",
    kind: "research",
    credits: 1,
    estimatedUsd: cost("SCRAPECREATORS_MAX_REQUEST_USD"),
    payload: { requestHash },
    minimumPlan: ["refresh", "advertiserAds", "advertisers"].includes(
      input.mode,
    )
      ? "pro"
      : "starter",
  });
  let page: ProviderPage;
  if (!hold.fresh) {
    if (hold.job.state !== "completed" || !hold.job.result.page)
      throw new PlatformError(
        409,
        "This research request has already been submitted. Check usage before submitting another.",
      );
    page = hold.job.result.page as ProviderPage;
  } else {
    let unbilled = false;
    let reportCredits: number | null = null;
    let issue = "The advertising service did not confirm a usable response.";
    let httpStatus = 502;
    try {
      const response = await fetch(request.url, {
        method: request.method,
        body: request.body,
        cache: "no-store",
        redirect: "error",
        signal: AbortSignal.timeout(35000),
        headers: {
          "x-api-key": process.env.SCRAPECREATORS_API_KEY!,
          ...(request.body ? { "content-type": "application/json" } : {}),
        },
      });
      if (!response.ok) {
        if (response.status === 429) {
          issue = "The advertising service has reached its request limit.";
          httpStatus = 429;
        } else if (response.status === 401 || response.status === 403) {
          issue =
            "The advertising service needs an account or permissions check.";
          httpStatus = 503;
        } else if (response.status === 402) {
          issue =
            "The advertising service account has insufficient provider credits.";
          httpStatus = 503;
        } else if (response.status >= 500) {
          issue = "The advertising service is temporarily unavailable.";
          httpStatus = 503;
        }
      }
      const body = object(await readRadarJson(response, 12 * 1024 * 1024));
      unbilled = body.credits_charged === 0;
      if (!response.ok) throw new Error("Provider failure.");
      page = normalizeResponse(input, body, new Date().toISOString());
      reportCredits =
        typeof body.credits_charged === "number" &&
        Number.isFinite(body.credits_charged)
          ? body.credits_charged
          : null;
    } catch {
      await settleBrandJob(
        hold.job.id,
        unbilled ? "failed" : "requires_reconciliation",
      );
      throw new PlatformError(
        httpStatus,
        issue +
          (unbilled
            ? " The research credit was released."
            : " This request needs review. Check workspace usage before trying again."),
      );
    }
    await settleBrandJob(
      hold.job.id,
      "completed",
      { page, providerCredits: reportCredits },
      unbilled ? 0 : undefined,
    );
  }
  const recorded = await ctx.db.rpc("brand_record_radar_page", {
    p_workspace: w,
    p_id: hold.job.id,
    p_hash: fingerprint,
    p_request: requestHash,
    p_page: page,
    p_watch: input.watchId && input.mode === "refresh" ? input.watchId : null,
  });
  check(recorded.error);
  return outputPage(ctx, page, hold.job.id, !hold.fresh);
}
export const radarActions = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("research"),
    input: researchSchema,
    key: z.uuid(),
  }),
  z.object({
    action: z.literal("save"),
    id: z.uuid(),
    saved: z.boolean(),
    collection: z.string().trim().max(80).optional(),
    notes: z.string().trim().max(2500).optional(),
  }),
  z.object({
    action: z.literal("analyze"),
    id: z.uuid(),
    mode: z.enum(["worksheet", "ai"]),
    key: z.uuid(),
  }),
  z.object({
    action: z.literal("watch"),
    id: z.string().regex(/^\d{1,32}$/),
    proof: z.uuid(),
    category: z.enum(fashionCategories),
    country: z.enum(
      Object.keys(radarCountries) as [
        keyof typeof radarCountries,
        ...(keyof typeof radarCountries)[],
      ],
    ),
    website: z.string().max(1000),
  }),
  z.object({ action: z.literal("unwatch"), id: z.uuid() }),
]);
export async function mutateRadar(
  ctx: Context,
  action: z.infer<typeof radarActions>,
) {
  if (ctx.role === "viewer")
    throw new PlatformError(
      403,
      "An owner or editor can change workspace research.",
    );
  const w = ctx.workspace.id as string;
  if (action.action === "research")
    return research(ctx, action.input, action.key);
  if (action.action === "watch") {
    const company = await companyProof(ctx, action.id, action.proof);
    const website = safeRadarUrl(action.website);
    if (action.website && !website)
      throw new PlatformError(400, "Use a public HTTPS website address.");
    const r = await ctx.db
      .from("brand_competitors")
      .upsert(
        {
          workspace_id: w,
          advertiser_id: company.id,
          name: company.name,
          website,
          category: action.category,
          country: action.country,
          platform: "meta",
        },
        { onConflict: "workspace_id,platform,advertiser_id,country" },
      )
      .select("id")
      .single();
    check(r.error);
    return r.data;
  }
  if (action.action === "unwatch") {
    const r = await ctx.db
      .from("brand_competitors")
      .delete()
      .eq("workspace_id", w)
      .eq("id", action.id);
    check(r.error);
    return { ok: true };
  }
  const ref = await refById(ctx, action.id);
  let changes: Record<string, unknown>;
  if (action.action === "save") {
    changes = { saved: action.saved };
    if (action.collection !== undefined) changes.collection = action.collection;
    if (action.notes !== undefined) changes.notes = action.notes;
  } else {
    let analysis: RadarAnalysis;
    if (action.mode === "worksheet") analysis = worksheet(ref.ad);
    else {
      if (!radarSettings().ai)
        throw new PlatformError(
          503,
          "AI analysis is awaiting configuration. Open the research worksheet.",
        );
      if (!ref.ad.copy)
        throw new PlatformError(
          422,
          "The source has no text excerpt to analyze. Open the research worksheet.",
        );
      const hold = await reserveBrandJob({
        workspaceId: w,
        userId: ctx.user.id,
        key: action.key,
        operation: "radar.analysis",
        kind: "research",
        provider: "gemini",
        credits: 1,
        estimatedUsd: cost("BRAND_ANALYSIS_MAX_REQUEST_USD"),
        payload: { reference: ref.id, retrieved: ref.ad.retrieved },
        minimumPlan: "pro",
      });
      if (!hold.fresh) {
        if (hold.job.state !== "completed" || !hold.job.result.analysis)
          throw new PlatformError(
            409,
            "The analysis was already submitted. Check workspace usage.",
          );
        analysis = hold.job.result.analysis as RadarAnalysis;
      } else {
        try {
          analysis = await interpretAd(ref.ad);
        } catch {
          await settleBrandJob(hold.job.id, "requires_reconciliation");
          throw new PlatformError(
            502,
            "The AI provider request needs review. The research worksheet remains available.",
          );
        }
        await settleBrandJob(hold.job.id, "completed", { analysis });
      }
    }
    changes = { analysis: { ...analysis, basedOn: ref.ad.retrieved } };
  }
  const r = await ctx.db
    .from("brand_ad_references")
    .update(changes)
    .eq("workspace_id", w)
    .eq("id", ref.id)
    .select(refFields)
    .single();
  check(r.error);
  return r.data as RadarReference;
}
export async function getRadarBrief(workspaceId: string, referenceId: string) {
  if (!z.uuid().safeParse(referenceId).success) return null;
  const r = await adminDb()
    .from("brand_ad_references")
    .select("ad,analysis")
    .eq("workspace_id", workspaceId)
    .eq("id", referenceId)
    .eq("saved", true)
    .maybeSingle();
  check(r.error);
  return r.data ? originalRadarBrief(r.data.ad, r.data.analysis) : null;
}
export async function radarDashboard(
  ctx: Context,
  params: URLSearchParams,
): Promise<RadarDashboard> {
  const w = ctx.workspace.id;
  const view = z
    .enum(["ads", "saved", "competitors"])
    .parse(params.get("view") || "ads");
  const ad = externalId(params.get("ad")),
    platform = z
      .enum(["meta", "tiktok"])
      .parse(params.get("platform") || "meta");
  const before = params.get("before");
  let refs: RadarReference[] = [],
    watches: RadarWatch[] = [],
    snapshots: RadarSnapshot[] = [],
    history: RadarObservation[] = [];
  if (view === "competitors") {
    const [entries, obs] = await Promise.all([
      ctx.db
        .from("brand_competitors")
        .select("id,name,advertiser_id,website,category,country,platform")
        .eq("workspace_id", w)
        .order("name")
        .limit(250),
      ctx.db
        .from("brand_competitor_snapshots")
        .select(
          "id,competitor_id,retrieved_at,ads,baseline,new_ids,returning_ids,offers,new_offers",
        )
        .eq("workspace_id", w)
        .order("retrieved_at", { ascending: false })
        .limit(100),
    ]);
    check(entries.error);
    check(obs.error);
    watches = entries.data as RadarWatch[];
    snapshots = obs.data as RadarSnapshot[];
  } else if (view === "saved" || ad) {
    let q = ctx.db
      .from("brand_ad_references")
      .select(refFields)
      .eq("workspace_id", w);
    if (ad) q = q.eq("platform", platform).eq("external_id", ad);
    else q = q.eq("saved", true);
    if (before) q = q.lt("id", z.uuid().parse(before));
    const result = await q.order("id", { ascending: false }).limit(41);
    check(result.error);
    refs = result.data as RadarReference[];
    if (ad && refs[0]) {
      const obs = await ctx.db
        .from("brand_ad_observations")
        .select("retrieved_at,format,active")
        .eq("workspace_id", w)
        .eq("ref_id", refs[0].id)
        .order("retrieved_at", { ascending: false })
        .limit(50);
      check(obs.error);
      history = obs.data as RadarObservation[];
    }
  }
  return {
    ...radarSettings(),
    refs: refs.slice(0, 40),
    nextBefore: refs.length > 40 ? refs[39].id : null,
    watches,
    snapshots,
    history,
  };
}
