import { NextResponse } from "next/server";
import { z } from "zod";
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
      .object({ share: z.uuid(), decision: z.enum(["dismiss", "revoke"]) })
      .safeParse(Object.fromEntries(await request.formData()));
    if (!input.success)
      throw new PlatformError(400, "Invalid moderation request.");
    const { error } = await adminDb().rpc("wearit_moderate", {
      p_share: input.data.share,
      p_revoke: input.data.decision === "revoke",
    });
    if (error) throw error;
    return NextResponse.redirect(appUrl("/admin?notice=Report+reviewed."), 303);
  } catch (error) {
    return errorResponse(error);
  }
}
