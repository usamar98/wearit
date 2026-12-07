import "server-only";
import { sameOrigin } from "@/lib/platform/origin";
import { z } from "zod";
import { adminDb, errorResponse, requireUser } from "@/lib/platform/server";
import { offerSchema, safeLink } from "./rules";

export const bucket = "wearit-private";
export class RoomError extends Error {
  constructor(
    message: string,
    readonly status = 400,
  ) {
    super(message);
  }
}
export function check(error: { message: string } | null) {
  if (!error) return;
  if (error.message.includes("active_job_limit"))
    throw new RoomError(
      "Finish a current fitting before starting another.",
      429,
    );
  if (error.message.includes("upload_limit"))
    throw new RoomError(
      "Your photo library is full. Delete a photo to add another.",
      409,
    );
  if (error.message.includes("collection_limit"))
    throw new RoomError("You have reached your plan’s collection limit.", 409);
  if (error.message.includes("vote_limit"))
    throw new RoomError(
      "Too many votes from this network. Try again later.",
      429,
    );
  if (error.message.includes("invalid_option"))
    throw new RoomError("This vote is unavailable.", 404);
  throw new RoomError(
    "WearBrief could not access your wardrobe. Please try again.",
    503,
  );
}
export function failure(error: unknown) {
  if (error instanceof z.ZodError || error instanceof SyntaxError)
    return Response.json(
      { error: "Check the details and try again." },
      { status: 400 },
    );
  if (error instanceof RoomError)
    return Response.json({ error: error.message }, { status: error.status });
  return errorResponse(error);
}
export function ensureOrigin(request: Request) {
  const origin = request.headers.get("origin");
  if (origin && !sameOrigin(request))
    throw new RoomError("Open WearBrief to complete this action.", 403);
}
export async function member(
  request: Request,
  work: (userId: string) => Promise<Response>,
) {
  try {
    if (request.method !== "GET") ensureOrigin(request);
    return await work((await requireUser()).id);
  } catch (error) {
    return failure(error);
  }
}
export async function itemOffer(userId: string, id: string) {
  const { data, error } = await adminDb()
    .from("product_offers")
    .select("payload")
    .eq("id", id)
    .eq("user_id", userId)
    .maybeSingle();
  check(error);
  if (!data) throw new RoomError("This shopping result is unavailable.", 404);
  const product = offerSchema.parse(data.payload);
  return {
    ...product,
    url: safeLink(product.url),
    image: safeLink(product.image),
  };
}
export async function imagePath(
  userId: string,
  id: string,
  purpose?: "garment" | "portrait",
) {
  let query = adminDb()
    .from("uploaded_images")
    .select("id,object_path,purpose")
    .eq("user_id", userId)
    .eq("id", id);
  if (purpose) query = query.eq("purpose", purpose);
  const { data, error } = await query.maybeSingle();
  check(error);
  if (!data) throw new RoomError("Photo unavailable.", 404);
  return String(data.object_path);
}
export async function blobFrom(path: string) {
  const { data, error } = await adminDb().storage.from(bucket).download(path);
  check(error);
  if (!data) throw new RoomError("Image unavailable.", 404);
  return data;
}
export async function serveImage(path: string, download = false) {
  const blob = await blobFrom(path);
  return new Response(blob, {
    headers: {
      "Content-Type": "image/jpeg",
      "Cache-Control": "private,no-store",
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "no-referrer",
      ...(download
        ? { "Content-Disposition": 'attachment; filename="WearBrief-look.jpg"' }
        : {}),
    },
  });
}
export const json = (data: unknown) =>
  Response.json(data, { headers: { "Cache-Control": "private,no-store" } });
