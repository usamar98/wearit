import type { MetadataRoute } from "next";
import { searchSite } from "@/lib/seo/environment";
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      disallow: ["/api/", "/auth/", "/account", "/billing", "/brands/billing"],
    },
    sitemap: searchSite.indexable
      ? searchSite.origin + "/sitemap.xml"
      : undefined,
  };
}
