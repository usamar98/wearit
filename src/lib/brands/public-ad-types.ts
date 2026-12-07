export type PublicAdMedia = {
  kind: "image" | "video" | "youtube";
  url: string;
  poster?: string;
};

export type PublicAdCreative = {
  id: string;
  platform: string;
  advertiser: string | null;
  copy: string | null;
  source: string;
  media: PublicAdMedia | null;
  provenance: "archive" | "live";
};

export type PublicAdSearchResult = {
  ads: PublicAdCreative[];
  coverage: "archive" | "live" | "mixed";
  unavailableSources: string[];
};
