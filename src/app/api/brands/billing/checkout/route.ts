import { NextResponse } from "next/server";
import { brandCheckout } from "@/lib/brands/billing";
import { isBusinessOfferId } from "@/lib/brands/plans";
import {
  PlatformError,
  requireUser,
  formError,
  verifyOrigin,
} from "@/lib/platform/server";
import { z } from "zod";

export async function POST(request: Request) {
  try {
    verifyOrigin(request);
    const user = await requireUser();
    const json = request.headers
      .get("content-type")
      ?.includes("application/json");
    const input = json
      ? await request.json()
      : Object.fromEntries(await request.formData());
    if (
      !isBusinessOfferId(input?.plan) ||
      !z.uuid().safeParse(input.workspaceId).success ||
      !z.uuid().safeParse(input.key).success
    )
      throw new PlatformError(
        400,
        "Choose a workspace and a current business offer.",
      );
    const url = await brandCheckout(
      user,
      input.workspaceId,
      input.plan,
      input.key,
    );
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
