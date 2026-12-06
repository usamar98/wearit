import { createHash } from "node:crypto";
import { z } from "zod";
import {
  adminDb,
  appUrl,
  verifyOrigin,
  errorResponse,
  PlatformError,
} from "@/lib/platform/server";
import { NextResponse } from "next/server";
export async function POST(request: Request) {
  try {
    verifyOrigin(request);
    const token = z
      .string()
      .regex(/^[a-zA-Z0-9_-]{43}$/)
      .safeParse((await request.formData()).get("token"));
    if (!token.success) throw new PlatformError(400, "Invalid share link.");
    const { error } = await adminDb().rpc("wearit_report_share", {
      p_hash: createHash("sha256").update(token.data).digest("hex"),
    });
    if (error) throw error;
    return NextResponse.redirect(appUrl("/account/report-received"), 303);
  } catch (error) {
    return errorResponse(error);
  }
}
