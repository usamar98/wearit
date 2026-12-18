import { createHmac } from "node:crypto";
import { z } from "zod";
import { adminDb, PlatformError, errorResponse } from "../platform/server";
import { sameOrigin } from "../platform/origin";
import { ShoppingError } from "../shopping/providers";

export function privateJson(data: unknown, status = 200) {
  return Response.json(data, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
}
export function checkRequest(r: Request) {
  if (!sameOrigin(r))
    throw new PlatformError(403, "Please use the form on WearBrief.");
  if (
    Number(r.headers.get("content-length")) > 300000 &&
    r.headers.get("content-type")?.includes("application/json")
  )
    throw new PlatformError(413, "This look is too large.");
}
export function fail(e: unknown) {
  if (e instanceof z.ZodError || e instanceof SyntaxError)
    return privateJson(
      { error: "Check your outfit details, prices and sizes." },
      400,
    );
  if (e instanceof ShoppingError)
    return privateJson({ error: e.message }, e.status);
  return errorResponse(e);
}
export function settings(testing = false) {
  const db = Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.SUPABASE_SECRET_KEY,
  );
  const enabled =
    db && (testing || Number(process.env.OUTFIT_DAILY_BUDGET_USD) > 0);
  const feed = Boolean(process.env.OUTFIT_CATALOG_URL);
  const photo = Boolean(
    enabled &&
      process.env.GEMINI_API_KEY &&
      (testing ||
        (process.env.GEMINI_MODEL &&
          Number(process.env.GEMINI_REQUEST_MAX_USD) > 0)),
  );
  const discovery = Boolean(
    enabled &&
      (testing || Number(process.env.SHOPPING_REQUEST_MAX_USD) > 0) &&
      (process.env.SHOPPING_PROVIDER === "serpapi"
        ? process.env.SERPAPI_API_KEY
        : process.env.DATAFORSEO_LOGIN && process.env.DATAFORSEO_PASSWORD),
  );
  const pass = Boolean(
    enabled &&
      feed &&
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY &&
      process.env.OUTFIT_PASS_ENABLED === "true" &&
      process.env.FAL_KEY &&
      process.env.STRIPE_SECRET_KEY &&
      process.env.STRIPE_WEBHOOK_SECRET &&
      (!process.env.STRIPE_SECRET_KEY.includes("_live_") ||
        process.env.STRIPE_LIVE_ENABLED === "true"),
  );
  return { photo, discovery, feed, pass };
}
export function signature(value: string) {
  if (!process.env.SUPABASE_SECRET_KEY)
    throw new PlatformError(503, "Shopping is unavailable.");
  return createHmac("sha256", process.env.SUPABASE_SECRET_KEY)
    .update("outfit:" + value)
    .digest("hex");
}
export async function reserve(
  r: Request,
  action: string,
  cost: number,
  calls: number,
) {
  const viewer =
    r.headers.get("x-vercel-forwarded-for") ||
    r.headers.get("x-real-ip") ||
    "unknown";
  const limit = Number(process.env.OUTFIT_DAILY_BUDGET_USD);
  if (
    !Number.isFinite(limit) ||
    !Number.isFinite(cost) ||
    cost < 0.000001 ||
    limit <= 0
  )
    throw new PlatformError(503, "This feature is currently unavailable.");
  const { data, error } = await adminDb().rpc("outfit_reserve", {
    p_bucket:
      action + ":" + signature(new Date().toISOString().slice(0, 10) + viewer),
    p_cost: cost,
    p_limit: limit,
    p_calls: calls,
  });
  if (error || !data)
    throw new PlatformError(
      429,
      "The daily allowance is unavailable. Use the free calculator or try again tomorrow.",
    );
}
