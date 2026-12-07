import { adminDb } from "@/lib/platform/server";
import type { BrandJob } from "@/lib/brands/credits";
import {
  discardUnusedGenerationFiles,
  refreshGeneration,
} from "@/lib/brands/fal-service";

export const runtime = "nodejs";
export const maxDuration = 60;
export async function GET(request: Request) {
  if (
    !process.env.CRON_SECRET ||
    request.headers.get("authorization") !== "Bearer " + process.env.CRON_SECRET
  )
    return new Response(null, { status: 401 });
  const { data, error } = await adminDb()
    .from("brand_jobs")
    .select("*")
    .eq("provider", "fal")
    .eq("kind", "generation")
    .in("state", ["queued", "processing"])
    .order("updated_at", { ascending: true })
    .limit(4);
  if (error) return new Response(null, { status: 503 });
  const [outcomes, cleanup] = await Promise.all([
    Promise.allSettled(((data ?? []) as BrandJob[]).map(refreshGeneration)),
    discardUnusedGenerationFiles(),
  ]);
  return Response.json(
    {
      checked: outcomes.length,
      delayed: outcomes.filter((item) => item.status === "rejected").length,
    },
    {
      status: cleanup ? 503 : 200,
      headers: { "Cache-Control": "private, no-store" },
    },
  );
}
