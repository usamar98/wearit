import type { Metadata } from "next";
import { brand } from "../site";
import { searchSite } from "./environment";
import { cardPath, publicPages } from "./registry";
export function publicMetadata(path: string): Metadata {
  const page = publicPages.get(path);
  if (!page) return { robots: { index: false, follow: false } };
  const { origin, indexable } = searchSite;
  const title = page.title.includes(brand) ? page.title : `${page.title} | ${brand}`;
  const url = origin ? origin + path : undefined;
  const images = origin
    ? [
        {
          url: origin + cardPath(path, "social"),
          width: 1200,
          height: 630,
          alt: title,
        },
      ]
    : [];
  return {
    title: { absolute: title },
    description: page.description,
    other: { "wearit-public-page": path },
    alternates: url ? { canonical: url } : undefined,
    robots: { index: indexable, follow: indexable },
    openGraph: {
      type: page.kind === "article" ? "article" : "website",
      title,
      description: page.description,
      siteName: brand,
      url,
      images,
    },
    twitter: {
      card: "summary_large_image",
      title,
      description: page.description,
      images,
    },
  };
}
