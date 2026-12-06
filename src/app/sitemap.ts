import type { MetadataRoute } from "next";
import { publicPages } from "@/lib/seo/registry";
import { searchSite } from "@/lib/seo/environment";
export default function sitemap(): MetadataRoute.Sitemap {
  if (!searchSite.indexable || !searchSite.origin) return [];
  const origin = searchSite.origin;
  return [...publicPages].map(([path, page]) => ({
    url: origin + path,
    lastModified: page.updated,
    images: [origin + "/editorial/" + page.image + ".webp"],
  }));
}
