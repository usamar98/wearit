import { z } from "zod";
import {
  adminDb,
  errorResponse,
  requireUser,
  verifyOrigin,
} from "@/lib/platform/server";
import { safeUrl } from "@/lib/shopping/normalize";

export async function POST(req: Request) {
  try {
    verifyOrigin(req);
    const user = await requireUser();
    const body = z
      .object({ url: z.string().max(2000) })
      .safeParse(await req.json());
    const url = body.success ? safeUrl(body.data.url) : null;
    if (!url)
      return Response.json(
        { error: "Paste the full HTTPS product link." },
        { status: 400 },
      );
    // Reuse a retailer listing already obtained from the shopping provider. Never fetch a supplied URL.
    const { data, error } = await adminDb()
      .from("product_offers")
      .select("payload")
      .eq("user_id", user.id)
      .eq("payload->>url", url)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (error)
      return Response.json(
        { error: "Could not check past product links." },
        { status: 503 },
      );
    return Response.json(
      { title: data?.payload?.title ?? null },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (e) {
    return errorResponse(e);
  }
}
