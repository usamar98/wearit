import { adminDb, PlatformError } from "./server";
import { plans } from "./plans";
type CreditState = "reserved" | "committed" | "released";
export type Reservation = { id: string; fresh: boolean; status: CreditState };
function usd(value: string | number | undefined) {
  const amount = Number(value);
  return Number.isFinite(amount) && amount > 0
    ? Math.ceil(amount * 1_000_000)
    : 0;
}
export async function syncCredits(userId: string) {
  const { error } = await adminDb().rpc("wearit_sync_credits", {
    p_user: userId,
    p_free: plans[0].search,
  });
  if (error)
    throw new PlatformError(503, "Credit history is temporarily unavailable.");
}
export async function hasMembership(userId: string) {
  await syncCredits(userId);
  const { data, error } = await adminDb()
    .from("credit_balances")
    .select("id")
    .eq("user_id", userId)
    .in("plan", ["basic", "annual", "premium", "style_pass"])
    .gt("entitled_ratio", 0)
    .or(`expires_at.is.null,expires_at.gt.${new Date().toISOString()}`)
    .limit(1);
  if (error)
    throw new PlatformError(503, "Membership is temporarily unavailable.");
  return !!data?.length;
}
export async function reserveCredit(input: {
  userId: string;
  key: string;
  kind: "search" | "tryon" | "ai";
  costUsd: number;
}): Promise<Reservation> {
  const cost = usd(input.costUsd);
  if (!cost)
    throw new PlatformError(
      503,
      "Provider spending estimates must be configured before this feature can run.",
    );
  const { data, error } = await adminDb().rpc("wearit_reserve", {
    p_user: input.userId,
    p_key: input.key,
    p_kind: input.kind,
    p_cost: cost,
    p_cap: usd(process.env.DAILY_API_BUDGET_USD),
    p_user_cap: usd(
      process.env.USER_DAILY_API_BUDGET_USD || process.env.DAILY_API_BUDGET_USD,
    ),
    p_free: plans[0].search,
    p_promo: process.env.FREE_TRYON_ENABLED === "true",
  });
  if (error) {
    if (error.message.includes("test allowance exhausted"))
      throw new PlatformError(
        429,
        "Your complimentary allowance for this feature renews on the first of next month (UTC).",
      );
    if (error.message.includes("insufficient"))
      throw new PlatformError(
        402,
        "There are no credits available for this request.",
      );
    if (error.message.includes("limit"))
      throw new PlatformError(
        429,
        "Today's provider limit or your request limit has been reached. Try again later.",
      );
    if (error.message.includes("conflict"))
      throw new PlatformError(
        409,
        "That request identifier was already used for a different operation.",
      );
    throw new PlatformError(
      503,
      "Credit reservation is temporarily unavailable.",
    );
  }
  return data as Reservation;
}
export async function settleCredit(
  userId: string,
  id: string,
  status: "committed" | "released",
) {
  const { error } = await adminDb().rpc("wearit_settle", {
    p_user: userId,
    p_id: id,
    p_status: status,
  });
  if (error)
    throw new PlatformError(
      503,
      "The credit update could not be saved. Please check your usage history.",
    );
}
