import type { MetadataRoute } from "next";
import { searchSite } from "@/lib/seo/environment";
export default function sitemap(): MetadataRoute.Sitemap {
  if (!searchSite.indexable || !searchSite.origin) return [];
  return ["/", "/brands/pricing", "/personal", "/create", "/outfit-budget-calculator", "/pricing", "/contact"].map(path => ({ url: searchSite.origin + path }));
}
