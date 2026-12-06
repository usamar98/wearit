import { adminDb } from "@/lib/platform/server";
import { getSearch } from "@/lib/shopping/jobs";

export const maxDuration = 60;
export async function GET(request: Request) {
  if (
    !process.env.CRON_SECRET ||
    request.headers.get("authorization") !== "Bearer " + process.env.CRON_SECRET
  )
    return Response.json({ error: "Unauthorized." }, { status: 401 });
  const db = adminDb();
  const pending = await db
    .from("search_history")
    .select("id,user_id")
    .or(
      "status.eq.pending,and(status.in.(done,failed),reservation_id.not.is.null,settled_at.is.null)",
    )
    .order("last_poll", { ascending: true, nullsFirst: true })
    .limit(12);
  if (pending.error)
    return Response.json(
      { error: "Search reconciliation unavailable." },
      { status: 503 },
    );
  let completed = 0;
  await Promise.allSettled(
    pending.data.map(async (job) => {
      if ((await getSearch(job.user_id, job.id)).status === "done") completed++;
    }),
  );
  const expired = await db
    .from("search_history")
    .select("id,image_path")
    .not("image_path", "is", null)
    .lt("created_at", new Date(Date.now() - 86400_000).toISOString())
    .limit(40);
  if (expired.data?.length) {
    const { error } = await db.storage
      .from("wearit-private")
      .remove(expired.data.map((j) => j.image_path));
    if (!error)
      await db
        .from("search_history")
        .update({ image_path: null })
        .in(
          "id",
          expired.data.map((j) => j.id),
        );
  }
  await db
    .from("search_cache")
    .delete()
    .lt("expires_at", new Date().toISOString());
  return Response.json({ checked: pending.data.length, completed });
}
