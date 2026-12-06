import "server-only";
import { adminDb } from "@/lib/platform/server";
import { check } from "@/lib/wardrobe/server";
import type { ClosetGarment } from "./types";

export async function readCloset(userId: string, includePins = false) {
  const { data, error } = await adminDb().rpc("closet_contents", {
    owner_id: userId,
    include_pins: includePins,
  });
  check(error);
  return data as {
    garments: ClosetGarment[];
    pins: { collection_id: string; garment_id: string }[];
  };
}
