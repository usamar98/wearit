import { Landing } from "@/components/outfits/Landing";
import { description } from "@/lib/site";
import { canonicalOrigin } from "@/lib/seo/environment";
export const metadata = {
  title: { absolute: "Outfit Planner for Every Budget | WearBrief" },
  description,
  alternates: { canonical: "/" },
  openGraph: {
    title: "WearBrief · Get the look within your budget",
    description,
    images: ["/editorial/holiday-party.webp"],
  },
};

export default function Home() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            "@context": "https://schema.org",
            "@type": "WebApplication",
            name: "WearBrief",
            url: canonicalOrigin,
            applicationCategory: "LifestyleApplication",
            operatingSystem: "Web",
            description,
            offers: {
              "@type": "Offer",
              price: "0",
              priceCurrency: "USD",
              name: "Outfit planner",
            },
          }),
        }}
      />
      <Landing />
    </>
  );
}
