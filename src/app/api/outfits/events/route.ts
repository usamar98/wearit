import { z } from "zod";
import { cookies } from "next/headers";
import { testingCookie } from "@/lib/outfits/testing";
import { adminDb } from "@/lib/platform/server";
import { checkRequest, fail } from "@/lib/outfits/server";
const event = z.object({
  visitor: z.uuid(),
  action: z.enum([
    "completed",
    "owned",
    "swap",
    "save",
    "retailer",
    "compare",
    "photo",
    "preview",
    "checkout",
  ]),
});
export async function POST(r: Request) {
  try {
    checkRequest(r);
    if (
      process.env.NEXT_PUBLIC_GROWTH_ANALYTICS_ENABLED === "true" &&
      r.headers.get("dnt") !== "1" &&
      !(await cookies()).has(testingCookie)
    ) {
      const { visitor, action } = event.parse(await r.json());
      await adminDb().rpc("outfit_track", {
        p_visitor: visitor,
        p_action: action,
      });
    }
    return new Response(null, { status: 204 });
  } catch (e) {
    return fail(e);
  }
}
