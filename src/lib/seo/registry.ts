import { description } from "../site";
import { entries, type SeoEntry } from "./content";

export const hubs = {
  "/tools": {
    title: "Fashion shopping tools",
    description:
      "Compare clothing prices, plan an outfit budget, find a garment from a photo or explore virtual try-on.",
    kind: "tool",
    image: "winter-edit",
  },
  "/occasions": {
    title: "Occasion outfit ideas",
    description:
      "Plan looks for Christmas dinner, office parties, winter weddings and New Year’s Eve with a budget and a dress code.",
    kind: "occasion",
    image: "holiday-party",
  },
  "/styles": {
    title: "Fashion styles and outfit formulas",
    description:
      "Explore the proportions and pieces behind classic tailoring and streetwear, then adapt a formula to your wardrobe.",
    kind: "style",
    image: "off-duty",
  },
  "/outfits": {
    title: "Outfits by budget",
    description:
      "Build a complete look around a total spending limit and keep a reserve for shipping, taxes or a last-minute swap.",
    kind: "outfit",
    image: "off-duty",
  },
  "/guides": {
    title: "Fashion shopping guides",
    description:
      "Practical guides to picture search, fitting previews, retailer price comparisons and dressing for winter events.",
    kind: "article",
    image: "after-dark",
  },
} as const;
export const info = {
  "/about": {
    title: "About WearBrief",
    description:
      "Learn how WearBrief helps clothing brands produce campaigns and how shoppers use its personal closet, budget planner and virtual fitting room.",
    image: "winter-edit",
  },
  "/contact": {
    title: "Contact WearBrief",
    description:
      "Get help with WearBrief membership, credits, private images and product listings. Find the right contact for a retailer order.",
    image: "off-duty",
  },
  "/methodology": {
    title: "How WearBrief matches clothes and compares prices",
    description:
      "See how photo search, currency, delivery reports, budget boards and single-garment fitting previews work.",
    image: "fitting-after",
  },
} as const;
export const keyPages = {
  "/personal": {
    title: "Personal WearBrief — outfit planner, closet and virtual fitting room",
    description: "Plan an outfit around your closet and budget. Explore upcoming occasions, try a garment on your photo and shop the pieces you still need.",
    image: "off-duty",
  },
  "/": {
    title: "AI Fashion Photography & Campaign Builder",
    description,
    image: "winter-edit",
  },
  "/pricing": {
    title: "WearBrief pricing for virtual try-on and shopping",
    description:
      "Compare the free shopping allowance, $9 monthly Basic membership, one-time Style Pass and annual plan. See how search and fitting credits renew.",
    image: "fitting-after",
  },
} as const;
export const dates = {
  "/personal": "2026-12-07",
  "/": "2026-12-08",
  "/pricing": "2026-12-06",
  "/about": "2026-12-08",
  "/methodology": "2026-12-06",
  "/contact": "2026-12-06",
} as const;

export function isApproved(entry: SeoEntry) {
  return (
    entry.status === "approved" &&
    entry.indexable &&
    entry.sections.length >= 2 &&
    entry.related.length > 0 &&
    entry.faqs.length > 0 &&
    !!entry.intent &&
    !!entry.alt &&
    /^\d{4}-\d\d-\d\d$/.test(entry.updated)
  );
}
export const publishedEntries = entries.filter(isApproved);
for (const field of ["path", "title", "description", "h1"] as const) {
  const values = publishedEntries.map((entry) =>
    entry[field].trim().toLowerCase(),
  );
  if (new Set(values).size !== values.length)
    throw new Error(
      "Duplicate approved editorial " +
        field +
        ". Review the registry before building.",
    );
}
export const catalogue = new Map(
  publishedEntries.map((entry) => [entry.path, entry]),
);
export const publicPages = new Map<
  string,
  {
    title: string;
    description: string;
    image: string;
    updated: string;
    kind: string;
  }
>([
  ...Object.entries({ ...keyPages, ...info }).map(
    ([path, meta]) =>
      [
        path,
        { ...meta, updated: dates[path as keyof typeof dates], kind: "site" },
      ] as const,
  ),
  ...Object.entries(hubs).map(
    ([path, hub]) =>
      [
        path,
        {
          ...hub,
          updated:
            publishedEntries
              .filter((e) => e.kind === hub.kind)
              .map((e) => e.updated)
              .sort()
              .at(-1) || "2026-12-06",
        },
      ] as const,
  ),
  ...publishedEntries.map((entry) => [entry.path, entry] as const),
]);
export function hubFor(kind: SeoEntry["kind"]) {
  return Object.entries(hubs).find(([, h]) => h.kind === kind)!;
}
export function publicImagePath(path: string, image: string) {
  return path === "/" ? "/home-studio/ivory-blazer-model.webp" : "/editorial/" + image + ".webp";
}
export function cardPath(path: string, format: "social" | "pin") {
  return (
    "/editorial-cards/" + format + (path === "/" ? "/home" : path) + ".jpg"
  );
}
