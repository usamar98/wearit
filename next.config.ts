import type { NextConfig } from "next";
import { canonicalOrigin, migratedHosts, searchSite } from "./src/lib/seo/environment";

const noIndex = { key: "X-Robots-Tag", value: "noindex, nofollow, noarchive" };
// Chrome includes the origin on native POSTs from these first-party forms.
// Cross-origin links still receive no referrer.
const privateFormPages = new Set(["login", "signup", "account", "billing", "brands/billing"]);
const privateAreas = ["account", "api", "auth", "billing", "brands/billing", "login", "signup", "privacy", "refunds", "terms"];

const config: NextConfig = {
  poweredByHeader: false,
  images: {
    deviceSizes: [384, 480, 640, 750, 828, 1080, 1200, 1600, 1920],
    imageSizes: [32, 48, 64, 96, 128, 256],
  },
  devIndicators: false,
  experimental: { inlineCss: true },
  async redirects() {
    return [{ source: "/pricing", destination: "/brands/pricing", permanent: true }, ...migratedHosts.map(host => ({
      // Keep signed webhooks, in-flight Auth callbacks and deployment assets on their original host.
      source: "/:path((?!api(?:/|$)|auth(?:/|$)|_next(?:/|$)).*)",
      has: [{ type: "host" as const, value: host.replaceAll(".", "\\.") }],
      destination: canonicalOrigin + "/:path",
      permanent: true,
    }))];
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          ...(!searchSite.indexable ? [noIndex] : []),
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          {
            key: "Permissions-Policy",
            value: "camera=(self), microphone=(), geolocation=()",
          },
        ],
      },
      ...(process.env.VERCEL_ENV === "production" &&
      searchSite.indexable &&
      searchSite.origin
        ? [
            {
              source: "/:path*",
              missing: [
                new URL(searchSite.origin).hostname,
                ...(searchSite.origin === canonicalOrigin ? migratedHosts : []),
              ].map(host => ({
                type: "host" as const,
                value: host.replaceAll(".", "\\."),
              })),
              headers: [noIndex],
            },
          ]
        : []),
      ...privateAreas.map((area) => ({
        source: "/" + area + "/:path*",
        headers: [
          noIndex,
          { key: "Referrer-Policy", value: privateFormPages.has(area) ? "same-origin" : "no-referrer" },
          { key: "Cache-Control", value: "private, no-store" },
        ],
      })),
    ];
  },
};
export default config;
