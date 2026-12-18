import {brandBillingLive} from "./billing-mode";
import type { User } from "@supabase/supabase-js";
import { adminDb, hasTestAccess, PlatformError } from "@/lib/platform/server";
import { falBudget } from "./test-budget";
import { brandPlanIds, type BrandPlan, type BusinessOfferId } from "./plans";
import { studioMembershipTier } from "./studio-plans";
import { brandGrowth, completeBrandGrowth } from "@/lib/growth/brands";

export type BrandProvider = "fal" | "scrapecreators" | "gemini";
export type BrandJob = {
  id: string;
  workspace_id: string;
  user_id: string;
  request_key: string;
  operation: string;
  provider: BrandProvider | "dataforseo";
  provider_request_id: string | null;
  state:
    | "queued"
    | "processing"
    | "completed"
    | "failed"
    | "requires_reconciliation";
  kind: "generation" | "research";
  credits: number;
  estimate_micros: number;
  actual_micros: number | null;
  payload: Record<string, unknown>;
  result: Record<string, unknown>;
  created_at: string;
  updated_at: string;
};
export type BrandPurchase = {
  id: string;
  plan: BrandPlan;
  offer: BusinessOfferId | null;
  purchased_at: string;
  expires_at: string;
  state: "active" | "on_hold";
  amount_paid: number;
  generation: number;
  research: number;
  workspace_limit: number;
};
export function brandDbError(error: { message: string }): never {
  const message = error.message;
  if (message === "Workspace access denied")
    throw new PlatformError(403, message);
  if (
    /^Insufficient brand credits|^A qualifying active brand plan/.test(message)
  )
    throw new PlatformError(402, message);
  if (
    /^Request key already used|^Workspace limit reached|^Workspace exceeds|^An existing business membership|^Another business checkout/.test(
      message,
    )
  )
    throw new PlatformError(409, message);
  if (
    /^(Checkout limit|Concurrent job limit|Daily usage limit|Provider spending ceiling)/.test(
      message,
    )
  )
    throw new PlatformError(429, message);
  if (/^(Provider spending is paused|Verify provider balance)/.test(message))
    throw new PlatformError(503, message);
  throw new PlatformError(503, "Business account data is unavailable.");
}
export async function brandWorkspaceAccess(
  workspaceId: string,
  userId: string,
  ownerOnly = false,
) {
  const db = adminDb();
  const { data, error } = await db
    .from("brand_members")
    .select("role,brand_workspaces!inner(owner_id)")
    .eq("workspace_id", workspaceId)
    .eq("user_id", userId)
    .maybeSingle();
  if (error) brandDbError(error);
  if (!data || (ownerOnly && data.role !== "owner"))
    throw new PlatformError(403, "Workspace access denied");
  const workspace = data.brand_workspaces as unknown as { owner_id: string };
  if (ownerOnly && workspace.owner_id !== userId)
    throw new PlatformError(403, "Workspace access denied");
  return {
    ownerId: workspace.owner_id,
    role: data.role as "owner" | "editor" | "viewer",
  };
}
export async function readBrandWallet(workspaceId: string, user: User) {
  const membership = await brandWorkspaceAccess(workspaceId, user.id);
  return readMemberWallet(membership.ownerId, membership.role, user);
}

// For server callers that have already verified this user's workspace membership.
export async function readMemberWallet(ownerId: string, role: "owner" | "editor" | "viewer", user: User) {
  const complimentary = role === "owner" && ownerId === user.id && hasTestAccess(user);
  const db = adminDb(), live = brandBillingLive();
  // Selecting the stored row also works while an existing project awaits migration.
  // Only the explicit purchase fields below are returned to the dashboard.
  const read = () => db.from("brand_entitlements").select("*")
    .eq("owner_id", ownerId)
    .eq("live_mode",live)
    .order("purchased_at", { ascending: false });
  let rows = await read();
  if (rows.error) brandDbError(rows.error);
  const now = Date.now();
  if (rows.data?.some(p => p.offer === "yearly" && p.state === "active" &&
      Date.parse(p.credit_refresh_at) <= now && Date.parse(p.expires_at) > now)) {
    const sync = await db.rpc("brand_sync_allowances", { p_owner: ownerId, p_live: live });
    if (sync.error) brandDbError(sync.error);
    rows = await read();
    if (rows.error) brandDbError(rows.error);
  }
  const purchases: BrandPurchase[] = (rows.data ?? []).map(p => ({
    id: p.id, plan: p.plan, offer: p.offer ?? null, purchased_at: p.purchased_at, expires_at: p.expires_at,
    state: p.state, amount_paid: p.amount_paid, generation: p.generation, research: p.research,
    workspace_limit: p.workspace_limit,
  }));
  const expires = (p: BrandPurchase) => p.offer === "lifetime" ? Infinity : Date.parse(p.expires_at);
  const valid = purchases.filter(
    (p) => p.state === "active" && Date.parse(p.purchased_at) <= now && expires(p) > now,
  );
  const best = valid
    .slice()
    .sort(
      (a, b) =>
        brandPlanIds.indexOf(b.plan) - brandPlanIds.indexOf(a.plan) ||
        expires(b) - expires(a),
    )[0];
  const membership = valid.find(p => p.offer !== null);
  const displayed = membership ?? best;
  return {
    generation: valid.reduce((n, p) => n + p.generation, 0),
    research: valid.reduce((n, p) => n + p.research, 0),
    complimentary,
    plan: complimentary ? "max" as const : best?.plan ?? (null as BrandPlan | null),
    offer: membership?.offer ?? null,
    studioTier: studioMembershipTier(membership),
    expiresAt: displayed?.offer === "lifetime" ? null : displayed?.expires_at ?? null,
    workspaceLimit: Math.max(complimentary ? 10 : 1, ...valid.map((p) => p.workspace_limit)),
    purchases: role === "owner" ? purchases : [],
  };
}
function micros(usd: number) {
  const scaled = Math.ceil(usd * 1_000_000);
  if (!Number.isSafeInteger(scaled) || scaled < 0)
    throw new PlatformError(503, "Provider pricing needs verification.");
  return scaled;
}
function setting(name: string, fallback = 0) {
  const text = process.env[name];
  if (!text) return fallback;
  const n = Number(text);
  return Number.isFinite(n) && n >= 0 ? n : 0;
}
export type BrandReservation = {
  workspaceId: string;
  userId: string;
  key: string;
  operation: string;
  provider: BrandProvider;
  kind: "generation" | "research";
  credits: number;
  estimatedUsd: number;
  payload: Record<string, unknown>;
  minimumPlan?: BrandPlan;
};
export async function reserveBrandJob(
  input: BrandReservation,
): Promise<{ fresh: boolean; job: BrandJob }> {
  if (
    !input.key.trim() ||
    input.key.length > 200 ||
    !input.operation.trim() ||
    !Number.isSafeInteger(input.credits) ||
    input.credits <= 0 ||
    !(input.estimatedUsd > 0)
  )
    throw new PlatformError(400, "Invalid job request.");
  const budgetKey = {
    fal: "FAL_APPLICATION_BUDGET_USD",
    scrapecreators: "SCRAPECREATORS_APPLICATION_BUDGET_USD",
    gemini: "GEMINI_BRAND_APPLICATION_BUDGET_USD",
  }[input.provider];
  const verifiedAt = Date.parse(process.env.FAL_BALANCE_VERIFIED_AT ?? "");
  const ceiling =
    process.env.BRAND_PROVIDER_PAUSED === "true"
      ? 0
      : input.provider === "fal"
        ? falBudget().ceiling
        : setting(budgetKey);
  const kind = input.kind.toUpperCase();
  const { data, error } = await adminDb().rpc("brand_reserve_job", {
    ...(brandBillingLive()?{p_live:true}:{}),
    p_workspace: input.workspaceId,
    p_user: input.userId,
    p_key: input.key,
    p_operation: input.operation,
    p_provider: input.provider,
    p_kind: input.kind,
    p_credits: input.credits,
    p_estimate: micros(input.estimatedUsd),
    p_payload: input.payload,
    p_minimum: input.minimumPlan ?? "starter",
    p_ceiling: micros(ceiling),
    p_daily_jobs: Math.floor(setting("BRAND_DAILY_" + kind + "_JOBS", 10)),
    p_concurrency: Math.floor(setting("BRAND_MAX_CONCURRENT_JOBS", 2)),
    p_daily_micros: micros(setting("BRAND_DAILY_" + kind + "_USD", 1)),
    p_balance_micros: micros(setting("FAL_VERIFIED_BALANCE_USD")),
    p_balance_at: Number.isFinite(verifiedAt)
      ? new Date(verifiedAt).toISOString()
      : null,
    p_reserve_micros: micros(
      Math.max(8, setting("FAL_MINIMUM_RESERVE_USD", 8)),
    ),
  });
  if (error) brandDbError(error);
  if (data.fresh && input.kind === "generation")
    await brandGrowth("brand_generation_started", data.job.id);
  return data as { fresh: boolean; job: BrandJob };
}
export async function submittedBrandJob(
  jobId: string,
  providerRequestId: string,
) {
  const { error } = await adminDb().rpc("brand_submit_job", {
    p_job: jobId,
    p_request: providerRequestId,
  });
  if (error) brandDbError(error);
}
export async function settleBrandJob(
  jobId: string,
  state: "completed" | "failed" | "requires_reconciliation",
  result: Record<string, unknown> = {},
  actualUsd?: number,
) {
  const { error } = await adminDb().rpc("brand_settle_job", {
    p_job: jobId,
    p_state: state,
    p_result: result,
    p_actual: actualUsd === undefined ? null : micros(actualUsd),
  });
  if (error) brandDbError(error);
  if (state === "completed")
    await completeBrandGrowth("brand_generation_started", jobId);
}
export async function readBrandJob(
  workspaceId: string,
  userId: string,
  jobId: string,
) {
  await brandWorkspaceAccess(workspaceId, userId);
  const { data, error } = await adminDb()
    .from("brand_jobs")
    .select("*")
    .eq("workspace_id", workspaceId)
    .eq("id", jobId)
    .maybeSingle();
  if (error) brandDbError(error);
  if (!data) throw new PlatformError(404, "Job unavailable.");
  return data as BrandJob;
}
