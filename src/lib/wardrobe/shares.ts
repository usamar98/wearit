import { createHash, randomBytes } from "node:crypto";
import { z } from "zod";
import { adminDb } from "@/lib/platform/server";
import { check, RoomError } from "./server";
import { snapshot } from "./library";
import { type Look, uuid } from "./rules";
import { snapshotPreview } from "./preview";
export const shareInput = z
  .object({
    kind: z.enum(["look", "poll"]),
    consent: z.literal(true),
    looks: z
      .array(z.object({ collectionId: uuid, resultId: uuid.nullable() }))
      .min(1)
      .max(4),
  })
  .refine((x) =>
    x.kind === "look"
      ? x.looks.length === 1
      : x.looks.length >= 2 &&
        x.looks.every((look) => look.resultId !== null) &&
        new Set(x.looks.map((look) => look.resultId)).size === x.looks.length,
  );
const tokenSchema = z.string().regex(/^[A-Za-z0-9_-]{43}$/);
export const digest = (token: string) =>
  createHash("sha256").update(token).digest("hex");
export async function createShare(
  userId: string,
  input: z.infer<typeof shareInput>,
) {
  const token = randomBytes(32).toString("base64url");
  const looks = await Promise.all(
    input.looks.map((look) =>
      snapshot(userId, look.collectionId, look.resultId),
    ),
  );
  const result = await adminDb().rpc("wardrobe_publish", {
    owner_id: userId,
    digest: digest(token),
    looks,
    share_kind: input.kind,
  });
  check(result.error);
  await adminDb().from("usage_events").insert({
    event_type: "share_created",
    user_id: userId,
    source: input.kind,
  });
  return {
    url: "/" + (input.kind === "look" ? "share" : "vote") + "/" + token,
    id: result.data,
  };
}
export async function readShare(token: string) {
  if (!tokenSchema.safeParse(token).success)
    throw new RoomError("This shared look is unavailable.", 404);
  const db = adminDb();
  const link = await db
    .from("share_links")
    .select("id,user_id,snapshot,kind")
    .eq("token_hash", digest(token))
    .eq("revoked", false)
    .maybeSingle();
  check(link.error);
  if (!link.data) throw new RoomError("This shared look is unavailable.", 404);
  const looks = link.data.snapshot as Look[];
  return {
    id: link.data.id as string,
    owner: link.data.user_id as string,
    kind: link.data.kind as "look" | "poll",
    looks,
  };
}
export async function publicShare(token: string) {
  const { id, kind, looks } = await readShare(token);
  const db = adminDb();
  const options =
    kind === "poll"
      ? await db
          .from("poll_options")
          .select("id,position,poll_votes(count)")
          .eq("poll_id", id)
          .order("position")
      : { data: [], error: null };
  check(options.error);
  return {
    kind,
    looks: looks.map((look, position) => ({
      name: look.name,
      products: look.products,
      image: look.resultId
        ? "/api/shares/" + token + "/image/" + position
        : null,
    })),
    options: (options.data ?? []).map((opt) => ({
      id: opt.id,
      count: opt.poll_votes[0]?.count ?? 0,
    })),
  };
}

export async function shareMetadata(token: string, kind: "look" | "poll") {
  try {
    return snapshotPreview(token, kind, await readShare(token));
  } catch {
    return snapshotPreview(token, kind, null);
  }
}
