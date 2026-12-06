import type { NextConfig } from "next";

const privateAreas = [
  "account",
  "admin",
  "api",
  "auth",
  "billing",
  "builder",
  "discover",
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
  devIndicators: false,
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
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
