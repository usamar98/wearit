import { adminDb } from "@/lib/platform/server";
import { refreshJob } from "@/lib/wardrobe/jobs";
import { check, failure, json } from "@/lib/wardrobe/server";
export const maxDuration = 60;
export async function GET(request: Request) {
  try {
    if (
      !process.env.CRON_SECRET ||
      request.headers.get("authorization") !==
        "Bearer " + process.env.CRON_SECRET
    )
      return new Response(null, { status: 401 });
    const result = await adminDb()
      .from("tryon_jobs")
      .select("id,user_id")
      .in("status", ["created", "submitting", "processing"])
      .order("updated_at")
      .limit(10);
    check(result.error);
    const outcomes = await Promise.allSettled(
      (result.data ?? []).map((job) => refreshJob(job.user_id, job.id)),
    );
    return json({
      checked: outcomes.length,
      delayed: outcomes.filter((outcome) => outcome.status === "rejected")
        .length,
    });
  } catch (error) {
    return failure(error);
  }
}
