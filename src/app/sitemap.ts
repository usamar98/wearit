import type { MetadataRoute } from "next";
import { publicImagePath, publicPages } from "@/lib/seo/registry";
import { searchSite } from "@/lib/seo/environment";
import { brandPublicPages } from "@/lib/brands/marketing";
export default function sitemap(): MetadataRoute.Sitemap {
  if (!searchSite.indexable || !searchSite.origin) return [];
  const origin = searchSite.origin;
  return [...[...publicPages].map(([path, page]) => ({
    url: origin + path,
    lastModified: page.updated,
    images: [origin + publicImagePath(path, page.image)],
  })), ...brandPublicPages.map(page=>({url:origin+page.path,images:[origin+page.image]}))];
}
