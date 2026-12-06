import "server-only";
import { z } from "zod";
import { hasMembership } from "@/lib/platform/credits";
import { adminDb } from "@/lib/platform/server";
import { readForm, readInspiration } from "@/lib/shopping/image";
import { ShoppingError } from "@/lib/shopping/providers";
import { uuid } from "@/lib/wardrobe/rules";
import { check, RoomError } from "@/lib/wardrobe/server";
import { closetCategories, type ClosetGarment } from "./types";

const name = z.string().trim().min(1).max(80);
const category = z.enum(closetCategories);
const uniqueIds = (limit: number) =>
  z
    .array(uuid)
    .max(limit)
    .refine((ids) => new Set(ids).size === ids.length);
const saveOutfit = z
  .object({
    key: uuid,
    name,
    market: z.enum(["US", "GB", "CA", "AU"]),
    budgetCents: z.number().int().min(0).max(10_000_000),
    garmentIds: uniqueIds(12),
    offerIds: uniqueIds(4),
  })
  .refine((value) => value.garmentIds.length + value.offerIds.length > 0);
const markOwned = z.object({
  action: z.literal("markOwned"),
  collectionId: uuid,
  productId: uuid,
  category: category.optional(),
});

function checkCloset(error: { message: string } | null) {
  if (!error) return;
  const errors: Record<string, [string, number]> = {
    closet_key_conflict: [
      "This save has already been used for different details. Try a new save.",
      409,
    ],
    closet_photo_limit: [
      "Your closet has 100 photos. Remove a photo-backed garment to add another photo.",
      409,
    ],
    closet_garment_unavailable: [
      "A pinned garment is no longer in your closet. Choose your pins again.",
      404,
    ],
    closet_offer_unavailable: [
      "A shopping piece is unavailable for this outfit or market.",
      404,
    ],
    closet_over_budget: [
      "The missing pieces cost more than your budget. Change a piece or increase the budget.",
      409,
    ],
    closet_bad_selection: [
      "Choose valid, distinct pieces for this outfit.",
      400,
    ],
    closet_category_needed: ["Choose a category for this closet item.", 400],
    closet_pin_limit: [
      "An outfit can hold up to 12 pinned pieces. Choose “Complete this look” and unpin a piece to make room in a new version.",
      409,
    ],
  };
  const known = errors[error.message];
  if (known) throw new RoomError(...known);
  check(error);
}
export async function addGarment(
  userId: string,
  request: Request,
): Promise<ClosetGarment> {
  try {
    const form = await readForm(request);
    const id = uuid.parse(form.get("id") ?? crypto.randomUUID());
    const title = name.parse(form.get("name"));
    const kind = category.parse(form.get("category"));
    const file = form.get("photo");
    if (file !== null && form.get("consent") !== "yes")
      throw new RoomError("Confirm that you can store this garment photo.");
    const jpeg = file === null ? null : await readInspiration(file);
    const { error } = await adminDb().rpc("closet_add_garment", {
      owner_id: userId,
      garment_id: id,
      title,
      garment_category: kind,
      jpeg: jpeg ? "\\x" + jpeg.toString("hex") : null,
    });
    checkCloset(error);
    return { id, name: title, category: kind, photoId: jpeg ? id : null };
  } catch (error) {
    if (error instanceof ShoppingError)
      throw new RoomError(error.message, error.status);
    throw error;
  }
}

export async function removeGarment(userId: string, id: string) {
  const { error } = await adminDb()
    .from("closet_garments")
    .delete()
    .eq("user_id", userId)
    .eq("id", id);
  check(error);
}

export async function garmentPhoto(userId: string, id: string) {
  const { data, error } = await adminDb()
    .from("closet_garments")
    .select("photo")
    .eq("user_id", userId)
    .eq("id", id)
    .eq("has_photo", true)
    .maybeSingle();
  check(error);
  if (!data?.photo)
    throw new RoomError("This garment photo is unavailable.", 404);
  // PostgREST serializes PostgreSQL bytea using its hex output format.
  const bytes = Buffer.from(data.photo.slice(2), "hex");
  return new Response(new Uint8Array(bytes), {
    headers: {
      "Content-Type": "image/jpeg",
      "Cache-Control": "private,no-store",
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "no-referrer",
    },
  });
}

export async function storeOutfit(userId: string, body: unknown) {
  const db = adminDb();
  if (body && typeof body === "object" && "action" in body) {
    const input = markOwned.parse(body);
    const { data, error } = await db.rpc("closet_mark_owned", {
      owner_id: userId,
      outfit_id: input.collectionId,
      saved_id: input.productId,
      chosen_category: input.category ?? null,
    });
    checkCloset(error);
    return { id: data };
  }
  const input = saveOutfit.parse(body);
  const { data, error } = await db.rpc("closet_save_outfit", {
    owner_id: userId,
    request_key: input.key,
    title: input.name,
    shopping_market: input.market,
    maximum_cents: input.budgetCents,
    garment_ids: input.garmentIds,
    offer_ids: input.offerIds,
    collection_limit: (await hasMembership(userId)) ? 200 : 3,
  });
  checkCloset(error);
  return { id: data };
}
