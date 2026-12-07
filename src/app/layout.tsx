import type { Metadata } from "next";
import localFont from "next/font/local";
import "./globals.css";
import { SiteFooter, SiteHeader } from "@/components/site-header";
import { brand, description } from "@/lib/site";
import { searchSite } from "@/lib/seo/environment";
import { getCampaign } from "@/lib/platform/campaign";
import { campaigns } from "@/lib/campaigns";

const bodyFont = localFont({
  src: [
    {
      path: "../../node_modules/@fontsource/dm-sans/files/dm-sans-latin-400-normal.woff2",
      weight: "400",
      style: "normal",
    },
    {
      path: "../../node_modules/@fontsource/dm-sans/files/dm-sans-latin-700-normal.woff2",
      weight: "700",
      style: "normal",
    },
  ],
  variable: "--wearit-sans",
  display: "swap",
  adjustFontFallback: "Arial",
});
const headlineFont = localFont({
  src: [
    {
      path: "../../node_modules/@fontsource/instrument-serif/files/instrument-serif-latin-400-normal.woff2",
      weight: "400",
      style: "normal",
    },
    {
      path: "../../node_modules/@fontsource/instrument-serif/files/instrument-serif-latin-400-italic.woff2",
      weight: "400",
      style: "italic",
    },
  ],
  variable: "--wearit-serif",
  display: "swap",
  adjustFontFallback: "Times New Roman",
});
export const metadata: Metadata = {
  metadataBase: searchSite.origin ? new URL(searchSite.origin) : null,
  robots: { index: searchSite.indexable, follow: searchSite.indexable },
  verification: {
    google: process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION || undefined,
    other: process.env.NEXT_PUBLIC_BING_SITE_VERIFICATION
      ? { "msvalidate.01": process.env.NEXT_PUBLIC_BING_SITE_VERIFICATION }
      : {},
  },
  title: {
    default: `${brand} — See it. Wear it. Shop it.`,
    template: `%s | ${brand}`,
  },
  description,
  openGraph: {
    siteName: brand,
    type: "website",
    images: searchSite.origin
      ? [searchSite.origin + "/editorial-cards/social/home.jpg"]
      : [],
  },
  twitter: { card: "summary_large_image" },
};
export default async function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const campaign = campaigns[await getCampaign()];
  return (
    <html lang="en" className={bodyFont.variable + " " + headlineFont.variable}>
      <head>
        <script
          defer
          src="https://www.ship-or-die.com/hackathon/verify.js"
          data-site="270936ca83d6b2c6758f99ab9d87fe64a2dc2b08"
        />
      </head>
      <body>
        <SiteHeader
          campaign={campaign}
          demo={process.env.DEMO_MODE === "true"}
        />
        <main id="main">{children}</main>
        <SiteFooter />
      </body>
    </html>
  );
}
