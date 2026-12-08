import type { NextConfig } from "next";
import { canonicalOrigin, migratedHosts, searchSite } from "./src/lib/seo/environment";

const noIndex = { key: "X-Robots-Tag", value: "noindex, nofollow, noarchive" };
// Chrome includes the origin on native POSTs from these first-party forms.
// Cross-origin links still receive no referrer.
const privateFormPages = new Set(["login", "signup", "account", "billing", "admin", "brands/billing"]);
const privateAreas = [
  "account",
  ...["dashboard","intelligence","studio","campaigns","products","brand-kit","assets","billing","settings"].map(p=>"brands/"+p),
  "admin",
  "api",
  "auth",
  "billing",
  "builder",
  "closet",
  "discover",
  "demo",
  "privacy",
  "refunds",
  "terms",
  "login",
  "saved",
  "search",
  "share",
  "signup",
  "stylist",
  "try-on",
  "usage",
  "vote",
];

const config: NextConfig = {
  poweredByHeader: false,
  images: {
    deviceSizes: [384, 480, 640, 750, 828, 1080, 1200, 1600, 1920],
    imageSizes: [32, 48, 64, 96, 128, 256],
  },
  devIndicators: false,
  experimental: { inlineCss: true },
  async redirects() {
    const aliases = Object.entries({
      "/compare-clothing-prices": "/clothing-price-comparison",
      "/affordable-designer-alternatives": "/designer-alternatives",
      "/christmas-party-outfits": "/occasions/christmas-party-outfits",
      "/new-years-eve-outfits": "/occasions/new-years-eve-outfits",
      "/winter-wedding-outfits": "/occasions/winter-wedding-guest-outfits",
      "/old-money-outfits": "/styles/old-money",
      "/streetwear-outfits": "/styles/streetwear",
      "/outfits-under-100": "/outfits/under-100",
      "/outfits-under-150": "/outfits/under-150",
    }).map(([source, destination]) => ({
      source,
      destination: searchSite.origin === canonicalOrigin && searchSite.indexable
        ? canonicalOrigin + destination
        : destination,
      permanent: true,
    }));
    return [{ source: "/pricing", destination: "/brands/pricing", permanent: true }, ...aliases, ...migratedHosts.map(host => ({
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
