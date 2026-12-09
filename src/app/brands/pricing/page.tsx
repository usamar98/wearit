import { BrandPageSchema } from "@/components/brands/BrandPageSchema";
import Link from "next/link";
import { BusinessPricing } from "@/components/brands/BusinessPricing";
import { brandMetadata } from "@/lib/brands/marketing";
import { brandBillingLive } from "@/lib/brands/billing-mode";
export const generateMetadata = () => brandMetadata("/brands/pricing");
export default function Pricing() {
  return (
    <div className="brand-wrap brand-section">
      <BrandPageSchema page="/brands/pricing" />
      <Link href="/brands">WearBrief for Brands</Link>
      <header className="brand-intro">
        <p className="brand-kicker">Business pricing</p>
        <h1>Choose your studio access.</h1>
        <p>
          Turn a product photo into an approved on-model look and download an image ad, carousel and short video
          in one ZIP.
        </p>
        <div className="brand-toolbar">
          <Link
            className="brand-primary"
            href="/signup?next=%2Fbrands%2Fdashboard"
          >
            Create a free brand workspace
          </Link>
        </div>
      </header>
      <BusinessPricing />
      <p className="brand-footnote">
        {brandBillingLive()
          ? "Prices are in US dollars. The workspace shows the final amount before you pay."
          : "This environment uses Stripe test checkout for approved testers. Your workspace shows checkout availability."}
      </p>
      <section className="brand-faq brand-section">
        <h2>Business plan questions</h2>
        {[
          [
            "Does lifetime access renew?",
            "Lifetime access is a single payment. Once your payment is confirmed, your studio access has no scheduled end date.",
          ],
          [
            "How can I manage my subscription?",
            "Choose monthly or annual billing at checkout. Open the billing portal from your workspace to manage payments or cancel renewal.",
          ],
          [
            "Can I use my outputs commercially?",
            "Use product images, logos, offers and model references you have commercial rights to use. Review generated garment details before publication and follow the selected model’s terms.",
          ],
          [
            "When can I see the generation cost?",
            "Your workspace shows the generation estimate before you approve each step.",
          ],
          [
            "Which files will I receive?",
            "Your campaign ZIP includes an image ad, individual carousel cards and a short video made from your approved look.",
          ],
        ].map(([question, answer]) => (
          <details key={question}>
            <summary>{question}</summary>
            <p>{answer}</p>
          </details>
        ))}
      </section>
    </div>
  );
}
