import { refreshJob } from "@/lib/wardrobe/jobs";
import { uuid } from "@/lib/wardrobe/rules";
import {
  check,
  imagePath,
  json,
  member,
  RoomError,
  serveImage,
} from "@/lib/wardrobe/server";
import { adminDb } from "@/lib/platform/server";
type Params = { params: Promise<{ id: string }> };
export async function GET(request: Request, { params }: Params) {
  return member(request, async (user) => {
    const id = uuid.parse((await params).id);
    const media = new URL(request.url).searchParams.get("media");
    const job = await refreshJob(user, id);
    if (media === "before" && job.portrait_id)
      return serveImage(await imagePath(user, job.portrait_id, "portrait"));
    if (media && job.status === "completed") {
      if (media !== "after" && media !== "download")
        throw new RoomError("Photo unavailable.", 404);
      const result = await adminDb()
        .from("tryon_results")
        .select("object_path")
        .eq("user_id", user)
        .eq("id", id)
        .maybeSingle();
      check(result.error);
      if (result.data)
        return serveImage(result.data.object_path, media === "download");
    }
    if (media) throw new RoomError("Photo unavailable.", 404);
    return json({
      id,
      status: job.status,
      message: job.failure,
      hasOriginal: Boolean(job.portrait_id),
      offerId: job.offer_id,
    });
  });
}
