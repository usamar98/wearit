import type { Metadata } from "next";
import Link from "next/link";
import localFont from "next/font/local";
import "./globals.css";
import styles from "./service-shell.module.css";
import { VerificationHead } from "./verification-head";
import { brand, description } from "@/lib/site";
import { searchSite } from "@/lib/seo/environment";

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
    default: `${brand} | Your account`,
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
        <header className={styles.header}>
          <Link className="wordmark" href="/" aria-label="WearBrief home">Wear<i>Brief</i><span>.</span></Link>
          <nav aria-label="Main navigation">
            <Link href="/brands/pricing">Pricing</Link>
            <Link href="/account">Account</Link>
          </nav>
        </header>
        <main id="main">{children}</main>
        <footer className={styles.footer}>
          <nav aria-label="Support and policies">
            <Link href="/contact">Support</Link>
            <Link href="/privacy">Privacy</Link>
            <Link href="/terms">Terms</Link>
            <Link href="/refunds">Refunds</Link>
          </nav>
        </footer>
      </body>
    </html>
  );
}
