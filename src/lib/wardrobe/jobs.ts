import "server-only";
import { createHmac } from "node:crypto";
import { z } from "zod";
import { adminDb, PlatformError } from "@/lib/platform/server";
import { reserveCredit, settleCredit } from "@/lib/platform/credits";
import { applicationOrigin } from "@/lib/seo/environment";
import { startSchema } from "./rules";
import { readFitting, submitFitting, virtualFittingCostUsd } from "./fal";
import { readFitting as readLegacyFitting } from "./fashn";
import { thumbnailData } from "./thumbnail";
import {
  blobFrom,
  bucket,
  check,
  imagePath,
  itemOffer,
  RoomError,
} from "./server";

type Input = z.infer<typeof startSchema>;
type Status =
  | "created"
  | "submitting"
  | "processing"
  | "completed"
  | "failed"
  | "review";
type Job = {
  id: string;
  user_id: string;
  status: Status;
  portrait_id: string | null;
  garment_id: string | null;
  offer_id: string | null;
  reservation_id: string | null;
  prediction_id: string | null;
  updated_at: string;
  failure: string | null;
};
const terminal = (status: Status) =>
  ["completed", "failed", "review"].includes(status);
async function jobFor(userId: string, id: string): Promise<Job> {
  const record = await adminDb()
    .from("tryon_jobs")
    .select("*")
    .eq("user_id", userId)
    .eq("id", id)
    .maybeSingle();
  check(record.error);
  if (!record.data) throw new RoomError("Fitting unavailable.", 404);
  return record.data as Job;
}
async function finish(
  job: Job,
  outcome: "completed" | "failed" | "abandoned",
  reason: string | null = null,
) {
  check(
    (
      await adminDb().rpc("wardrobe_finish_job", {
        owner_id: job.user_id,
        job_id: job.id,
        outcome,
        reason,
      })
    ).error,
  );
}
type FittingProvider = "fal" | "fashn";
// Direct FASHN jobs already store bare IDs. A prefix routes new jobs without a backfill.
export function fittingReference(provider: FittingProvider, requestId: string) {
  return provider === "fal" ? "fal:" + requestId : requestId;
}
export function callbackKey(id: string, provider: FittingProvider) {
  const secret = process.env.CRON_SECRET;
  return secret
    ? createHmac("sha256", secret)
        .update(provider + ":" + id)
        .digest("hex")
    : null;
}
async function asDataUri(path: string) {
  const blob = await blobFrom(path);
  return (
    "data:image/jpeg;base64," +
    Buffer.from(await blob.arrayBuffer()).toString("base64")
  );
}
export async function startJob(userId: string, input: Input) {
  const db = adminDb();
  const existing = await db
    .from("tryon_jobs")
    .select("id,status")
    .eq("user_id", userId)
    .eq("id", input.id)
    .maybeSingle();
  check(existing.error);
  if (existing.data && existing.data.status !== "created")
    return { id: input.id };
  const apiKey = process.env.FAL_KEY?.trim();
  if (!apiKey)
    throw new RoomError(
      "The fitting room is awaiting provider setup. Your credit has been kept.",
      503,
    );
  const portrait = await asDataUri(
    await imagePath(userId, input.portraitId, "portrait"),
  );
  let garment: string;
  if (input.offerId) {
    const product = await itemOffer(userId, input.offerId);
    if (
      !product.image ||
      !["tops", "bottoms", "one-pieces"].includes(product.category ?? "")
    )
      throw new RoomError("Upload a photo of a supported garment instead.");
    const thumbnail = await thumbnailData(
      product.image,
      process.env.TRUSTED_GARMENT_IMAGE_HOSTS,
    );
    if (!thumbnail)
      throw new RoomError(
        "This retailer’s photo cannot be imported. Choose “Use my own photo” and upload a garment screenshot.",
      );
    garment = thumbnail;
  } else {
    garment = await asDataUri(
      await imagePath(userId, input.garmentId!, "garment"),
    );
  }
  const created = await db.from("tryon_jobs").upsert(
    {
      id: input.id,
      user_id: userId,
      category: input.category,
      portrait_id: input.portraitId,
      garment_id: input.garmentId ?? null,
      offer_id: input.offerId ?? null,
    },
    { onConflict: "id", ignoreDuplicates: true },
  );
  check(created.error);
  const job = await jobFor(userId, input.id);
  if (job.status !== "created") return { id: job.id };
  if (
    job.portrait_id !== input.portraitId ||
    job.garment_id !== (input.garmentId ?? null) ||
    job.offer_id !== (input.offerId ?? null)
  )
    throw new RoomError("This fitting has already been started.", 409);
  let reservation;
  try {
    reservation = await reserveCredit({
      userId,
      key: "tryon:" + job.id,
      kind: "tryon",
      costUsd: virtualFittingCostUsd,
    });
  } catch (error) {
    if (
      !(error instanceof PlatformError) ||
      ![402, 409, 429].includes(error.status)
    )
      throw error;
    await db
      .from("tryon_jobs")
      .update({
        status: "failed",
        failure: "No credit was reserved. Check your balance and try again.",
      })
      .eq("id", job.id)
      .eq("status", "created");
    throw error;
  }
  if (reservation.status !== "reserved") return { id: job.id };
  const claim = await db
    .from("tryon_jobs")
    .update({
      status: "submitting",
      reservation_id: reservation.id,
      updated_at: new Date().toISOString(),
    })
    .eq("user_id", userId)
    .eq("id", job.id)
    .eq("status", "created")
    .select("id");
  check(claim.error);
  if (!claim.data?.length) {
    const current = await jobFor(userId, job.id);
    if (current.status === "failed")
      await settleCredit(userId, reservation.id, "released");
    return { id: job.id };
  }
  job.reservation_id = reservation.id;
  const secret = callbackKey(job.id, "fal");
  const site = applicationOrigin();
  const callback =
    site?.startsWith("https://") && secret
      ? new URL(
          "/api/try-on/callback/" + job.id + "?provider=fal&key=" + secret,
          site,
        ).href
      : undefined;
  const outcome = await submitFitting({
    apiKey,
    portrait,
    garment,
    garmentCategory: input.category,
    callback,
  });
  if (outcome.state === "declined")
    await finish(
      job,
      "failed",
      "The provider declined this fitting. Your credit was returned.",
    );
  if (outcome.state === "accepted")
    check(
      (
        await db
          .from("tryon_jobs")
          .update({
            prediction_id: fittingReference("fal", outcome.id),
            status: "processing",
            updated_at: new Date().toISOString(),
          })
          .eq("id", job.id)
          .in("status", ["submitting", "review"])
      ).error,
    );
  // An interrupted response can still represent a paid submission. Never resubmit this job.
  return { id: job.id };
}
export async function refreshJob(userId: string, id: string, force = false) {
  const job = await jobFor(userId, id);
  const elapsed = Date.now() - new Date(job.updated_at).valueOf();
  if (job.status === "submitting" && !job.prediction_id && elapsed > 300_000) {
    check(
      (
        await adminDb()
          .from("tryon_jobs")
          .update({
            status: "review",
            failure: "We are confirming the provider submission.",
            updated_at: new Date().toISOString(),
          })
          .eq("id", id)
          .eq("user_id", userId)
          .eq("status", "submitting")
          .is("prediction_id", null)
      ).error,
    );
    return jobFor(userId, id);
  }
  if (job.status === "created" && elapsed > 600_000) {
    await finish(
      job,
      "abandoned",
      "The fitting was interrupted before submission. Please start a new fitting.",
    );
    return jobFor(userId, id);
  }
  if (
    terminal(job.status) ||
    !job.prediction_id ||
    !job.reservation_id ||
    (!force && elapsed < 2000)
  )
    return job;
  const claim = await adminDb()
    .from("tryon_jobs")
    .update({ updated_at: new Date().toISOString() })
    .eq("id", id)
    .eq("status", "processing")
    .eq("updated_at", job.updated_at)
    .select("id");
  check(claim.error);
  if (!claim.data?.length) return jobFor(userId, id);
  const prev = await adminDb()
    .from("tryon_results")
    .select("id")
    .eq("id", id)
    .eq("user_id", userId)
    .maybeSingle();
  check(prev.error);
  if (!prev.data) {
    const isFal = job.prediction_id.startsWith("fal:");
    const apiKey = (
      isFal ? process.env.FAL_KEY : process.env.FASHN_API_KEY
    )?.trim();
    if (!apiKey) {
      if (isFal)
        throw new RoomError("The provider status is delayed. Check again shortly.", 503);
      await finish(
        job,
        "failed",
        "This fitting used our previous provider. Your credit was returned so you can start a new fitting.",
      );
      return jobFor(userId, id);
    }
    const outcome = isFal
      ? await readFitting(apiKey, job.prediction_id.slice(4))
      : await readLegacyFitting(apiKey, job.prediction_id);
    if (outcome.state === "delayed")
      throw new RoomError(
        "The provider status is delayed. Check again shortly.",
        503,
      );
    if (outcome.state === "waiting") return job;
    if (outcome.state === "failed" || outcome.state === "expired") {
      await finish(
        job,
        "failed",
        outcome.state === "failed"
          ? "The provider could not fit this garment. Your credit was returned."
          : "The output has expired. Your credit was returned.",
      );
      return jobFor(userId, id);
    }
    if (outcome.state !== "ready") return job;
    const bytes = outcome.image;
    const path = userId + "/results/" + id + ".jpg";
    check(
      (
        await adminDb().storage.from(bucket).upload(path, bytes, {
          contentType: "image/jpeg",
          upsert: true,
          cacheControl: "0",
        })
      ).error,
    );
    check(
      (
        await adminDb()
          .from("tryon_results")
          .upsert(
            { id, user_id: userId, object_path: path },
            { onConflict: "id" },
          )
      ).error,
    );
  }
  await finish(job, "completed");
  return jobFor(userId, id);
}
export async function history(userId: string) {
  const result = await adminDb()
    .from("tryon_jobs")
    .select("id,status,created_at")
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(100);
  check(result.error);
  return result.data;
}
