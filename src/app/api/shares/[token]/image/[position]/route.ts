import { readShare } from "@/lib/wardrobe/shares";
import { adminDb } from "@/lib/platform/server";
import { check, failure, RoomError, serveImage } from "@/lib/wardrobe/server";
export async function GET(
  _: Request,
  { params }: { params: Promise<{ token: string; position: string }> },
) {
  try {
    const { token, position } = await params;
    if (!/^[0-3]$/.test(position))
      throw new RoomError("Photo unavailable.", 404);
    const link = await readShare(token);
    const resultId = link.looks[Number(position)]?.resultId;
    if (!resultId) throw new RoomError("Photo unavailable.", 404);
    const row = await adminDb()
      .from("tryon_results")
      .select("object_path")
      .eq("id", resultId)
      .eq("user_id", link.owner)
      .maybeSingle();
    check(row.error);
    if (!row.data) throw new RoomError("Photo unavailable.", 404);
    return await serveImage(row.data.object_path);
  } catch (error) {
    return failure(error);
  }
}
