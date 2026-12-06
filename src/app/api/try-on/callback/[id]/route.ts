import { timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { callbackKey, refreshJob } from "@/lib/wardrobe/jobs";
import { uuid } from "@/lib/wardrobe/rules";
import { adminDb } from "@/lib/platform/server";
import { check, failure, json, RoomError } from "@/lib/wardrobe/server";
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const id = uuid.parse((await params).id);
    const expected = callbackKey(id);
    const key = new URL(request.url).searchParams.get("key");
    if (
      !expected ||
      !key ||
      !/^[a-f0-9]{64}$/.test(key) ||
      !timingSafeEqual(Buffer.from(key), Buffer.from(expected))
    )
      throw new RoomError("Unavailable.", 404);
    const { id: prediction } = z
      .object({ id: z.string().regex(/^[\w-]{1,128}$/) })
      .parse(await request.json());
    const db = adminDb();
    const data = await db
      .from("tryon_jobs")
      .select("user_id,prediction_id,status")
      .eq("id", id)
      .maybeSingle();
    check(data.error);
    if (
      !data.data ||
      (data.data.prediction_id && data.data.prediction_id !== prediction)
    )
      throw new RoomError("Unavailable.", 404);
    if (!data.data.prediction_id)
      check(
        (
          await db
            .from("tryon_jobs")
            .update({ prediction_id: prediction, status: "processing" })
            .eq("id", id)
            .in("status", ["submitting", "review"])
            .is("prediction_id", null)
        ).error,
      );
    await refreshJob(data.data.user_id, id, true);
    return json({ ok: true });
  } catch (error) {
    return failure(error);
  }
}
