import { z } from "zod";
import { readCloset } from "@/lib/closet/library";
import { adminDb } from "@/lib/platform/server";
import { hasMembership } from "@/lib/platform/credits";
import { bucket, check, itemOffer, RoomError } from "./server";
import { offerSchema, uuid, type Look } from "./rules";

const title = z.string().trim().min(1).max(80);
export const libraryAction = z.discriminatedUnion("action", [
  z.object({ action: z.literal("saveProduct"), offerId: uuid }),
  z.object({ action: z.literal("create"), name: title }),
  z.object({ action: z.literal("rename"), id: uuid, name: title }),
  z.object({ action: z.literal("addResult"), id: uuid, resultId: uuid }),
  z.object({ action: z.literal("addProduct"), id: uuid, productId: uuid }),
  z.object({ action: z.literal("removeItem"), id: uuid }),
  z.object({ action: z.literal("removeProduct"), id: uuid }),
  z.object({ action: z.literal("removeCollection"), id: uuid }),
  z.object({ action: z.literal("removeResult"), id: uuid }),
]);
export async function library(userId: string) {
  const db = adminDb();
  const [collections, products, items, results, shares, closet] =
    await Promise.all([
      db
        .from("outfit_collections")
        .select("id,name,market,budget_cents")
        .eq("user_id", userId)
        .order("created_at", { ascending: false }),
      db
        .from("saved_products")
        .select("id,offer_id,payload")
        .eq("user_id", userId)
        .order("created_at", { ascending: false }),
      db
        .from("outfit_items")
        .select("id,collection_id,result_id,product_id")
        .eq("user_id", userId),
      db
        .from("tryon_results")
        .select("id,created_at")
        .eq("user_id", userId)
        .order("created_at", { ascending: false }),
      db
        .from("share_links")
        .select("id,kind,created_at,revoked")
        .eq("user_id", userId)
        .eq("revoked", false)
        .order("created_at", { ascending: false }),
      readCloset(userId, true),
    ]);
  for (const query of [collections, products, items, results, shares])
    check(query.error);
  return {
    pins: closet.pins,
    garments: closet.garments,
    collections: collections.data ?? [],
    products: products.data ?? [],
    items: items.data ?? [],
    results: results.data ?? [],
    shares: shares.data ?? [],
  };
}
export async function changeLibrary(
  userId: string,
  input: z.infer<typeof libraryAction>,
) {
  const db = adminDb();
  if (input.action === "saveProduct") {
    const payload = await itemOffer(userId, input.offerId);
    check(
      (
        await db
          .from("saved_products")
          .upsert(
            { user_id: userId, offer_id: input.offerId, payload },
            { onConflict: "user_id,offer_id", ignoreDuplicates: true },
          )
      ).error,
    );
  } else if (input.action === "create") {
    const result = await db.rpc("wardrobe_create_collection", {
      owner_id: userId,
      title: input.name,
      allowed: (await hasMembership(userId)) ? 200 : 3,
    });
    check(result.error);
    return { ok: true, id: result.data };
  } else if (input.action === "rename") {
    check(
      (
        await db
          .from("outfit_collections")
          .update({ name: input.name })
          .eq("user_id", userId)
          .eq("id", input.id)
      ).error,
    );
  } else if (input.action === "addProduct" || input.action === "addResult") {
    const product = input.action === "addProduct";
    const key = product ? "product_id" : "result_id";
    const id = input.action === "addProduct" ? input.productId : input.resultId;
    const [collection, target] = await Promise.all([
      db
        .from("outfit_collections")
        .select("id,budget_cents")
        .eq("id", input.id)
        .eq("user_id", userId)
        .maybeSingle(),
      db
        .from(product ? "saved_products" : "tryon_results")
        .select("id")
        .eq("id", id)
        .eq("user_id", userId)
        .maybeSingle(),
    ]);
    check(collection.error);
    check(target.error);
    if (!collection.data || !target.data)
      throw new RoomError("This item or collection is unavailable.", 404);
    if (product && collection.data.budget_cents != null)
      throw new RoomError(
        "Open Complete My Look to build a new version within your budget.",
        409,
      );
    check(
      (
        await db
          .from("outfit_items")
          .upsert(
            { user_id: userId, collection_id: input.id, [key]: id },
            { onConflict: "collection_id," + key, ignoreDuplicates: true },
          )
      ).error,
    );
  } else if (input.action === "removeResult") {
    const result = await db
      .from("tryon_results")
      .select("object_path")
      .eq("user_id", userId)
      .eq("id", input.id)
      .maybeSingle();
    check(result.error);
    if (!result.data) throw new RoomError("This look is unavailable.", 404);
    check(
      (await db.storage.from(bucket).remove([result.data.object_path])).error,
    );
    check(
      (
        await db
          .from("tryon_jobs")
          .delete()
          .eq("id", input.id)
          .eq("user_id", userId)
          .eq("status", "completed")
      ).error,
    );
  } else {
    const table = {
      removeItem: "outfit_items",
      removeProduct: "saved_products",
      removeCollection: "outfit_collections",
    }[input.action];
    check(
      (await db.from(table).delete().eq("user_id", userId).eq("id", input.id))
        .error,
    );
  }
  return { ok: true };
}
export async function snapshot(
  userId: string,
  collectionId: string,
  resultId: string | null,
): Promise<Look> {
  const db = adminDb();
  const collection = await db
    .from("outfit_collections")
    .select("name")
    .eq("user_id", userId)
    .eq("id", collectionId)
    .maybeSingle();
  check(collection.error);
  if (!collection.data)
    throw new RoomError("This collection is unavailable.", 404);
  const items = await db
    .from("outfit_items")
    .select("result_id,product_id")
    .eq("user_id", userId)
    .eq("collection_id", collectionId);
  check(items.error);
  if (resultId && !items.data?.some((item) => item.result_id === resultId))
    throw new RoomError("Select a fitting saved in this collection.");
  const ids = (items.data ?? []).map((item) => item.product_id).filter(Boolean);
  if (!resultId && !ids.length)
    throw new RoomError("Add a product or fitting before sharing.");
  const products = ids.length
    ? await db
        .from("saved_products")
        .select("payload")
        .eq("user_id", userId)
        .in("id", ids)
    : { data: [], error: null };
  check(products.error);
  return {
    name: collection.data.name,
    resultId,
    products: (products.data ?? []).map((row) =>
      offerSchema.parse(row.payload),
    ),
  };
}
