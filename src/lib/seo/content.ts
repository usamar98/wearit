import { articles } from "./editorial/articles";
import { collections } from "./editorial/collections";
import { tools } from "./editorial/tools";
import { imageDescriptions, type SeoEntry } from "./editorial/types";

export type { SeoEntry } from "./editorial/types";
export { discoveryDimensions } from "./editorial/dimensions";

// A draft becomes eligible only when an editor records its meaningful update here.
// One row per reviewed URL lets editors retire a page without losing its copy.
const approvedUpdates: Readonly<Record<string, string>> = {
  "/virtual-try-on": "2026-12-06",
  "/find-clothes-from-picture": "2026-12-06",
  "/find-outfits-from-screenshot": "2026-12-06",
  "/clothing-price-comparison": "2026-12-06",
  "/ai-outfit-generator": "2026-12-06",
  "/ai-fashion-stylist": "2026-12-06",
  "/outfit-budget-calculator": "2026-12-06",
  "/designer-alternatives": "2026-12-06",
  "/occasions/christmas-party-outfits": "2026-12-06",
  "/occasions/new-years-eve-outfits": "2026-12-06",
  "/occasions/office-holiday-party-outfits": "2026-12-06",
  "/occasions/christmas-dinner-outfits": "2026-12-06",
  "/occasions/winter-wedding-guest-outfits": "2026-12-06",
  "/styles/old-money": "2026-12-06",
  "/styles/streetwear": "2026-12-06",
  "/outfits/under-100": "2026-12-06",
  "/outfits/under-150": "2026-12-06",
  "/guides/find-clothes-from-a-picture": "2026-12-06",
  "/guides/virtual-try-on-before-buying": "2026-12-06",
  "/guides/recreate-a-luxury-outfit-on-a-budget": "2026-12-06",
  "/guides/compare-clothing-prices-online": "2026-12-06",
  "/guides/christmas-party-outfits-by-budget": "2026-12-06",
  "/guides/new-years-eve-outfits-under-150": "2026-12-06",
  "/guides/find-affordable-designer-alternatives": "2026-12-06",
  "/guides/build-a-complete-outfit-on-a-budget": "2026-12-06",
  "/guides/choose-a-winter-wedding-guest-outfit": "2026-12-06",
  "/guides/how-accurate-are-virtual-fitting-rooms": "2026-12-06",
};

export const entries: SeoEntry[] = [...tools, ...collections, ...articles].map(
  (copy) => {
    const updated = approvedUpdates[copy.path];
    return {
      ...copy,
      alt: imageDescriptions[copy.image],
      updated: updated ?? "",
      status: updated ? "approved" : "draft",
      indexable: Boolean(updated),
    };
  },
);
