import type { Metadata } from "next";
import "@fontsource/dm-sans/latin-400.css";
import "@fontsource/dm-sans/latin-500.css";
import "@fontsource/dm-sans/latin-600.css";
import "@fontsource/dm-sans/latin-700.css";
import "@fontsource/instrument-serif/latin-400.css";
import "@fontsource/instrument-serif/latin-400-italic.css";
import "./globals.css";
import { SiteFooter, SiteHeader } from "@/components/site-header";
import { appOrigin, description } from "@/lib/site";
import { getCampaign } from "@/lib/platform/campaign";
import { campaigns } from "@/lib/campaigns";

export const metadata: Metadata = {
  metadataBase: new URL(appOrigin),
  title: {
    default: "WearIt — See it. Wear it. Shop it.",
    template: "%s | WearIt",
  },
  description,
  openGraph: {
    siteName: "WearIt",
    type: "website",
    images: [
      {
        url: "/editorial/winter-edit.webp",
        alt: "The WearIt winter fashion edit",
      },
    ],
  },
  twitter: { card: "summary_large_image" },
};
export default async function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const campaign = campaigns[await getCampaign()];
  return (
    <html lang="en">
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
