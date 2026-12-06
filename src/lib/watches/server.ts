import "server-only";
import { adminDb } from "@/lib/platform/server";
import { check, RoomError } from "@/lib/wardrobe/server";
import type { Offer } from "@/lib/shopping/types";
import type { OutfitWatchState, WatchAlert } from "./types";

type SavedListing = {
  product_id: string;
  listing_key: string | null;
  refresh_offer_id: string | null;
  payload: Offer;
};

export async function readWatch(
  userId: string,
  collectionId: string,
): Promise<OutfitWatchState> {
  const db = adminDb();
  const [collection, products, watch] = await Promise.all([
    db
      .from("outfit_collections")
      .select("id")
      .eq("id", collectionId)
      .eq("user_id", userId)
      .maybeSingle(),
    db.rpc("wearit_watch_products", {
      p_user: userId,
      p_collection: collectionId,
    }),
    db
      .from("outfit_price_watches")
      .select(
        "target_cents,outfit_watch_listings(product_id,price_cents,checked_at)",
      )
      .eq("collection_id", collectionId)
      .eq("user_id", userId)
      .maybeSingle(),
  ]);
  [collection.error, products.error, watch.error].forEach(check);
  if (!collection.data) throw new RoomError("Outfit unavailable.", 404);
  const items = products.data as SavedListing[];
  const keys = new Set(items.map((item) => item.listing_key));
  let reason = null;
  if (!items.length)
    reason =
      "Add a shopping item to watch this outfit. Owned clothes cost zero.";
  else if (items.length > 12)
    reason = "Price watches support up to 12 shopping items per outfit.";
  else if (keys.has(null))
    reason =
      "Every shopping item needs a direct retailer listing and a reported price. Use Compare on a shopping result to find seller offers.";
  else if (keys.size !== items.length)
    reason = "Remove duplicate listings to watch this outfit.";
  else if (new Set(items.map((item) => item.payload.market)).size !== 1)
    reason = "Choose shopping items from the same market to watch their total.";
  const quotes = new Map(
    watch.data?.outfit_watch_listings.map((row) => [row.product_id, row]),
  );
  return {
    reason,
    currency: items[0]?.payload.currency ?? null,
    targetCents: watch.data?.target_cents ?? null,
    pieces: reason
      ? []
      : items.map(({ product_id, payload, refresh_offer_id }) => ({
          id: product_id,
          title: payload.title,
          merchant: payload.merchant,
          market: payload.market,
          priceCents: Number(
            quotes.get(product_id)?.price_cents ?? payload.priceCents,
          ),
          checkedAt: quotes.get(product_id)?.checked_at ?? payload.checkedAt,
          refreshOfferId: refresh_offer_id,
        })),
  };
}

export async function setWatch(
  userId: string,
  collectionId: string,
  targetCents: number,
) {
  const { error } = await adminDb().rpc("wearit_watch_set", {
    p_user: userId,
    p_collection: collectionId,
    p_target: targetCents,
  });
  if (error?.message.includes("watch_collection_missing"))
    throw new RoomError("Outfit unavailable.", 404);
  if (error?.message.includes("watch_ineligible"))
    throw new RoomError(
      "The shopping items changed. Reopen this outfit to check whether its total can be watched.",
      409,
    );
  check(error);
}
export async function stopWatch(userId: string, collectionId: string) {
  const { error } = await adminDb()
    .from("outfit_price_watches")
    .delete()
    .eq("user_id", userId)
    .eq("collection_id", collectionId);
  check(error);
}
export async function inbox(userId: string): Promise<WatchAlert[]> {
  const db = adminDb();
  const { data, error } = await db
    .from("outfit_price_alerts")
    .select("id,collection_id,total_cents,target_cents,currency,created_at")
    .eq("user_id", userId)
    .is("read_at", null)
    .order("created_at", { ascending: false })
    .limit(30);
  check(error);
  if (!data?.length) return [];
  const names = await db
    .from("outfit_collections")
    .select("id,name")
    .eq("user_id", userId)
    .in("id", [...new Set(data.map((a) => a.collection_id))]);
  check(names.error);
  const outfits = new Map(names.data?.map((c) => [c.id, c.name]));
  return data.map((a) => ({
    id: a.id,
    collectionId: a.collection_id,
    name: outfits.get(a.collection_id) ?? "Saved outfit",
    totalCents: Number(a.total_cents),
    targetCents: a.target_cents,
    currency: a.currency,
    createdAt: a.created_at,
  }));
}
export async function dismissAlert(userId: string, id: string) {
  const { error } = await adminDb()
    .from("outfit_price_alerts")
    .update({ read_at: new Date().toISOString() })
    .eq("user_id", userId)
    .eq("id", id)
    .is("read_at", null);
  check(error);
}
