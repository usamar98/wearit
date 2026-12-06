import type { NextConfig } from "next";
import { searchSite } from "./src/lib/seo/environment";

const privateAreas = [
  "account",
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
    return Object.entries({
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
      destination,
      permanent: true,
    }));
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          ...(!searchSite.indexable
            ? [{ key: "X-Robots-Tag", value: "noindex, nofollow, noarchive" }]
            : []),
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          {
            key: "Permissions-Policy",
            value: "camera=(self), microphone=(), geolocation=()",
          },
        ],
      },
      ...privateAreas.map((area) => ({
        source: "/" + area + "/:path*",
        headers: [
          { key: "X-Robots-Tag", value: "noindex, nofollow, noarchive" },
          { key: "Referrer-Policy", value: "no-referrer" },
          { key: "Cache-Control", value: "private, no-store" },
        ],
      })),
    ];
  },
};
export default config;
