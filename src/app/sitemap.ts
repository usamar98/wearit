import type { MetadataRoute } from "next";
import { guides } from "@/lib/guides";
import { appOrigin } from "@/lib/site";
export default function sitemap(): MetadataRoute.Sitemap {
  return ["", "pricing", ...Object.keys(guides)].map((path) => ({
    url: appOrigin + "/" + path,
  }));
}
