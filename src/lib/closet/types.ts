export const closetCategories = [
  "tops",
  "bottoms",
  "one-pieces",
  "shoes",
  "bags",
  "accessories",
] as const;
export type ClosetCategory = (typeof closetCategories)[number];
export type ClosetGarment = {
  id: string;
  name: string;
  category: ClosetCategory;
  photoId: string | null;
};
