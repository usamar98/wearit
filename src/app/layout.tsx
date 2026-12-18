import type { Metadata } from "next";
import Link from "next/link";
import localFont from "next/font/local";
import "./globals.css";
import { OutfitNav, SiteFooter } from "@/components/outfits/Nav";
import "./outfit.css";
import "./planner.css";
import { VerificationHead } from "./verification-head";
import { brand, description } from "@/lib/site";
import { canonicalOrigin, searchSite } from "@/lib/seo/environment";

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
  metadataBase: new URL(searchSite.origin || canonicalOrigin),
  robots: { index: searchSite.indexable, follow: searchSite.indexable },
  verification: {
    google: process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION || undefined,
    other: process.env.NEXT_PUBLIC_BING_SITE_VERIFICATION
      ? { "msvalidate.01": process.env.NEXT_PUBLIC_BING_SITE_VERIFICATION }
      : {},
  },
  title: {
    default: `${brand} | Outfit planner & budget calculator`,
    template: `%s | ${brand}`,
  },
  description,
  openGraph: {
    siteName: brand,
    type: "website",
  },
  twitter: { card: "summary" },
};
export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={bodyFont.variable + " " + headlineFont.variable}>
      <VerificationHead />
      <body>
        <a className="skip-link" href="#main">Skip to content</a>
        <OutfitNav />
        <main id="main">{children}</main>
        <SiteFooter>
          <Link className="wordmark" href="/">Wear<i>Brief</i>.</Link>
          <nav aria-label="Support and policies">
            <Link href="/brands/dashboard">Fashion studio</Link>
            <Link href="/personal">Outfit planner</Link>
            <Link href="/outfit-budget-calculator">Budget calculator</Link>
            <Link href="/pricing">Pricing</Link>
            <Link href="/account">Account</Link>
            <Link href="/contact">Support</Link>
            <Link href="/privacy">Privacy</Link>
            <Link href="/terms">Terms</Link>
            <Link href="/refunds">Refunds</Link>
          </nav>
        </SiteFooter>
      </body>
    </html>
  );
}
