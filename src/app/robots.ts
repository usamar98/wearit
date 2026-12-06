import type { MetadataRoute } from "next";
import { searchSite } from "@/lib/seo/environment";
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: ["/", "/api/shares/"],
      disallow: ["/api/"],
    },
    sitemap: searchSite.indexable
      ? searchSite.origin + "/sitemap.xml"
      : undefined,
  };
}
