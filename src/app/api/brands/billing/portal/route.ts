import { NextResponse } from "next/server";
import { z } from "zod";
import { brandPortal } from "@/lib/brands/billing";
import {
  PlatformError,
  requireUser,
  formError,
  verifyOrigin,
} from "@/lib/platform/server";
export async function POST(request: Request) {
  try {
    verifyOrigin(request);
    const user = await requireUser(),
      json = request.headers.get("content-type")?.includes("application/json");
    const body = json
      ? await request.json()
      : Object.fromEntries(await request.formData());
    if (
      !z.uuid().safeParse(body?.workspaceId).success ||
      !z.uuid().safeParse(body?.purchaseId).success
    )
      throw new PlatformError(400, "Select a valid purchase.");
    const url = await brandPortal(body.workspaceId, user.id, body.purchaseId);
    return json
      ? NextResponse.json(
          { url },
          { headers: { "Cache-Control": "private, no-store" } },
        )
      : NextResponse.redirect(url, 303);
  } catch (error) {
    return formError(error, request, "/brands/billing");
  }
}
