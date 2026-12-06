import { NextResponse } from "next/server";
import { z } from "zod";
import { revalidateTag } from "next/cache";
import { campaignIds } from "@/lib/campaigns";
import {
  requireUser,
  isAdmin,
  adminDb,
  appUrl,
  errorResponse,
  PlatformError,
  verifyOrigin,
} from "@/lib/platform/server";
export async function POST(request: Request) {
  try {
    verifyOrigin(request);
    if (!isAdmin((await requireUser()).id))
      throw new PlatformError(403, "Administrator access is required.");
    const input = z
      .object({
        cap: z.coerce
          .number()
          .nonnegative()
          .max(Number(process.env.DAILY_API_BUDGET_USD || 0)),
        quota: z.coerce.number().int().min(0).max(10000),
        campaign: z.enum(campaignIds),
        search: z.enum(["true", "false"]),
        tryon: z.enum(["true", "false"]),
        ai: z.enum(["true", "false"]),
      })
      .safeParse(Object.fromEntries(await request.formData()));
    if (!input.success)
      throw new PlatformError(
        400,
        "Check your spending cap, quota, and campaign settings.",
      );
    const data = input.data,
      rows = [
        { key: "daily_cap_micros", value: Math.round(data.cap * 1e6) },
        { key: "daily_promo_quota", value: data.quota },
        { key: "active_campaign", value: data.campaign },
        ...(["search", "tryon", "ai"] as const).map((kind) => ({
          key: "enabled_" + kind,
          value: data[kind] === "true",
        })),
      ];
    const { error } = await adminDb()
      .from("app_settings")
      .upsert(
        rows.map((row) => ({ ...row, updated_at: new Date().toISOString() })),
      );
    if (error) throw error;
    revalidateTag("wearit-campaign", { expire: 0 });
    return NextResponse.redirect(appUrl("/admin?notice=Settings+saved."), 303);
  } catch (error) {
    return errorResponse(error);
  }
}
