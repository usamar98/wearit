import { adminDb, PlatformError, userDb } from "@/lib/platform/server";
import { brandGrowth } from "@/lib/growth/brands";
import { brandDbError } from "./credits";
import {
  demandReportSchema,
  type DemandQuery,
  type DemandReport,
} from "./demand";
import {
  demandEstimateMicros,
  DemandProviderError,
  fetchDemandSnapshot,
  resolveDemandLocation,
} from "./demand-provider";

const operation = "fashion_demand_v1";
type DB = ReturnType<typeof adminDb>;
const fields = "id,result,updated_at";
const money = (value: string | undefined) => {
  const usd = Number(value);
  return Number.isFinite(usd) &&
    usd > 0 &&
    Number.isSafeInteger(Math.floor(usd * 1e6))
    ? Math.floor(usd * 1e6)
    : 0;
};
export function demandAvailability(
  env: Readonly<Record<string, string | undefined>> = process.env,
  now = Date.now(),
) {
  const checked = Date.parse(env.DATAFORSEO_DEMAND_PRICING_VERIFIED_AT ?? "");
  const enabled =
    env.ENABLE_BRAND_DEMAND === "true" &&
    env.NODE_ENV !== "test" &&
    env.BRAND_PROVIDER_PAUSED !== "true" &&
    Boolean(env.DATAFORSEO_LOGIN && env.DATAFORSEO_PASSWORD) &&
    money(env.DATAFORSEO_DEMAND_BUDGET_USD) >= demandEstimateMicros &&
    Number.isFinite(checked) &&
    checked <= now &&
    now - checked <= 30 * 86_400_000;
  return {
    enabled,
    reason: enabled
      ? null
      : "Live research is paused. Saved reports are available.",
    estimatedUsd: demandEstimateMicros / 1e6,
    credits: 1,
  };
}
function reportFrom(row: { id: string; result: unknown }): DemandReport {
  const report = demandReportSchema.safeParse(
    (row.result as { report?: unknown } | null)?.report,
  );
  if (!report.success || report.data.id !== row.id)
    throw new PlatformError(503, "The saved report could not be verified.");
  return report.data;
}
function completedReports(db: DB) {
  return db
    .from("brand_jobs")
    .select(fields)
    .eq("provider", "dataforseo")
    .eq("operation", operation)
    .eq("state", "completed")
    .not("result->report", "is", null);
}
// This lookup also enforces the signed-in user's Postgres RLS membership policy.
export async function readDemandReport(workspaceId: string, id: string) {
  const db = await userDb();
  const { data, error } = await completedReports(db)
    .eq("workspace_id", workspaceId)
    .eq("id", id)
    .maybeSingle();
  if (error) brandDbError(error);
  return data ? reportFrom(data) : null;
}
export async function demandHistory(db: DB, workspace: string) {
  const { data, error } = await completedReports(db)
    .eq("workspace_id", workspace)
    .order("updated_at", { ascending: false })
    .limit(30);
  if (error) brandDbError(error);
  return (data ?? []).map(reportFrom);
}
export async function quoteDemand(
  db: DB,
  workspace: string,
  query: DemandQuery,
) {
  const { data, error } = await completedReports(db)
    .eq("workspace_id", workspace)
    .eq("payload->>keyword", query.keyword)
    .eq("payload->>country", query.country)
    .eq("payload->>language", query.language)
    .gt("updated_at", new Date(Date.now() - 7 * 86_400_000).toISOString())
    .order("updated_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) brandDbError(error);
  const availability = demandAvailability(),
    cached = data ? reportFrom(data) : null;
  return {
    ...availability,
    credits: cached ? 0 : availability.credits,
    estimatedUsd: cached ? 0 : availability.estimatedUsd,
    cached,
  };
}
type DemandJob = {
  id: string;
  state: string;
  result: unknown;
  created_at: string;
};
function reuse(job: DemandJob) {
  if (job.state === "completed") {
    if (!(job.result as { report?: unknown } | null)?.report)
      throw new PlatformError(
        409,
        "This search was closed without usable evidence.",
      );
    return { report: reportFrom(job), cached: true };
  }
  if (job.state === "failed")
    throw new PlatformError(
      409,
      "This request failed without a charge. Start a new search to retry.",
    );
  if (
    job.state === "requires_reconciliation" ||
    Date.now() - Date.parse(job.created_at) > 3600_000
  )
    throw new PlatformError(
      409,
      "This search is awaiting billing review. Its reservation is held.",
    );
  throw new PlatformError(
    409,
    "This search is already in progress. Open saved reports again shortly.",
  );
}

export async function runDemandResearch(
  db: DB,
  workspace: string,
  user: string,
  requestKey: string,
  query: DemandQuery,
) {
  const env = process.env;
  const common = {
    p_workspace: workspace,
    p_user: user,
    p_key: requestKey,
    p_query: query,
    p_estimate: demandEstimateMicros,
    p_daily_jobs: Number(env.BRAND_DAILY_RESEARCH_JOBS ?? 10),
    p_concurrency: Number(env.BRAND_MAX_CONCURRENT_JOBS ?? 2),
    p_daily_micros: money(env.BRAND_DAILY_RESEARCH_USD ?? "1"),
    p_live: env.VERCEL_ENV === "production",
  };
  // Never contact the provider for an existing result, an idempotent replay, or a held job.
  const probe = await db.rpc("brand_reserve_demand", {
    ...common,
    p_ceiling: 0,
  });
  if (!probe.error) return reuse(probe.data.job);
  if (probe.error.message !== "Provider spending is paused")
    brandDbError(probe.error);
  if (!demandAvailability().enabled)
    throw new PlatformError(503, "Live demand research is paused.");
  const credentials = {
    login: env.DATAFORSEO_LOGIN!,
    password: env.DATAFORSEO_PASSWORD!,
  };
  const location = await resolveDemandLocation(query, credentials).catch(() => {
    throw new PlatformError(
      503,
      "The market directory is unavailable. No credit was reserved.",
    );
  });
  if (!location)
    throw new PlatformError(
      422,
      "The provider does not list this country and language together.",
    );
  const reserved = await db.rpc("brand_reserve_demand", {
    ...common,
    p_ceiling: money(env.DATAFORSEO_DEMAND_BUDGET_USD),
  });
  if (reserved.error) brandDbError(reserved.error);
  const job: DemandJob = reserved.data.job;
  if (!reserved.data.fresh) return reuse(job);
  let receipt: Awaited<ReturnType<typeof fetchDemandSnapshot>>;
  try {
    receipt = await fetchDemandSnapshot(query, location, job.id, credentials);
  } catch (error) {
    const problem =
      error instanceof DemandProviderError
        ? error
        : new DemandProviderError(null, null);
    const settled = await db.rpc("brand_finish_demand", {
      p_job: job.id,
      p_receipt: problem.taskId,
      p_state: problem.confirmedUnbilled ? "failed" : "requires_reconciliation",
      p_result: { reportedMicros: problem.actualMicros },
      p_actual: problem.actualMicros,
    });
    if (settled.error) brandDbError(settled.error);
    throw new PlatformError(
      502,
      problem.confirmedUnbilled
        ? "The provider declined the search without a charge."
        : "The search needs billing review. WearBrief has held the reservation and will not retry automatically.",
    );
  }
  const settled = await db.rpc("brand_finish_demand", {
    p_job: job.id,
    p_receipt: receipt.taskId,
    p_state: "completed",
    p_result: { report: receipt.report },
    p_actual: receipt.actualMicros,
  });
  if (settled.error) brandDbError(settled.error);
  await brandGrowth("brand_demand_researched", job.id);
  return { report: receipt.report, cached: false };
}
