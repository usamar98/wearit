import { randomUUID } from "node:crypto";
import { Planner } from "@/components/outfits/Planner";
import { sample } from "@/lib/outfits/model";
import { canonicalOrigin } from "@/lib/seo/environment";
const description =
  "Add clothes, shoes and accessories to a free outfit cost calculator. Deduct pieces you own, set aside delivery and tax, and see what’s left.";
export const metadata = {
  title: "Free Outfit Budget Calculator by Clothing Item",
  description,
  alternates: { canonical: "/outfit-budget-calculator" },
};
export const dynamic = "force-dynamic";
export default function Calculator() {
  const example = sample(0, randomUUID());
  example.reserve = 0;
  example.pieces.forEach((piece) => (piece.owned = false));
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            "@context": "https://schema.org",
            "@type": "WebApplication",
            name: "Outfit Budget Calculator",
            url: canonicalOrigin + "/outfit-budget-calculator",
            description,
            applicationCategory: "LifestyleApplication",
            operatingSystem: "Web",
            offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
          }),
        }}
      />
      <Planner
        initial={example}
        config={{ feed: false, discovery: false, photo: false, pass: false }}
        mode="calculator"
      />
    </>
  );
}
