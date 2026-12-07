// Test submissions use the same cumulative ledger as every other brand fal job.
export function falBudget(
  env: Record<string, string | undefined> = process.env,
) {
  const setting = Number(env.FAL_APPLICATION_BUDGET_USD);
  const application = Number.isFinite(setting) && setting > 0 ? setting : 0;
  const testing = env.ENABLE_LIVE_GENERATION_TESTS === "true";
  const limit = Number(env.FAL_LIVE_TEST_BUDGET_USD);
  const ceiling = testing
    ? Math.min(application, Number.isFinite(limit) ? Math.max(0, limit) : 0, 3)
    : application;
  return { testing, ceiling };
}
