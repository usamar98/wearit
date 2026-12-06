import type { Market } from "@/lib/shopping/types";

export type WatchPiece = {
  id: string;
  title: string;
  merchant: string;
  refreshOfferId: string | null;
  market: Market;
  priceCents: number;
  checkedAt: string;
};
export type OutfitWatchState = {
  reason: string | null;
  currency: string | null;
  targetCents: number | null;
  pieces: WatchPiece[];
};
export type WatchAlert = {
  id: string;
  collectionId: string;
  name: string;
  targetCents: number;
  totalCents: number;
  currency: string;
  createdAt: string;
};
