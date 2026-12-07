import { timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { callbackKey, fittingReference, refreshJob } from "@/lib/wardrobe/jobs";
import { verifyFalWebhook } from "@/lib/wardrobe/fal-webhook";
import { uuid } from "@/lib/wardrobe/rules";
import { adminDb } from "@/lib/platform/server";
import { check, failure, json, RoomError } from "@/lib/wardrobe/server";
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const id = uuid.parse((await params).id);
    const query = new URL(request.url).searchParams;
    const provider = query.get("provider") ?? "fashn";
    if (provider !== "fal" && provider !== "fashn")
      throw new RoomError("Unavailable.", 404);
    const expected = callbackKey(id, provider);
    const key = query.get("key");
    if (
      !expected ||
      !key ||
      !/^[a-f0-9]{64}$/.test(key) ||
      !timingSafeEqual(Buffer.from(key), Buffer.from(expected))
    )
      throw new RoomError("Unavailable.", 404);
    const body = Buffer.from(await request.arrayBuffer());
    if (provider === "fal" && !(await verifyFalWebhook(request.headers, body)))
      throw new RoomError("Unavailable.", 403);
    // The callback only identifies the request. Read its result from the provider.
    const receipt = JSON.parse(body.toString("utf8"));
    const requestId = z.string().regex(/^[\w-]{1,128}$/)
      .parse(provider === "fal" ? receipt?.request_id : receipt?.id);
    const prediction = fittingReference(provider, requestId);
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
