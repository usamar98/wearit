import type { MetadataRoute } from "next";
import { appOrigin } from "@/lib/site";
export default function robots(): MetadataRoute.Robots {
  const privateAreas = [
    "/api/",
    "/account",
    "/admin",
    "/auth/",
    "/billing",
    "/builder",
    "/discover",
    "/login",
    "/saved",
    "/search",
    "/share/",
    "/signup",
    "/stylist",
    "/try-on",
    "/usage",
    "/vote/",
  ];
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: privateAreas,
      },
      {
        userAgent: [
          "facebookexternalhit",
          "Twitterbot",
          "Slackbot-LinkExpanding",
        ],
        disallow: privateAreas.filter(
          (path) => path !== "/share/" && path !== "/vote/",
        ),
        allow: ["/", "/api/shares/"],
      },
    ],
    sitemap: appOrigin + "/sitemap.xml",
  };
}
