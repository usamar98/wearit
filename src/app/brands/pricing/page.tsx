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
          Research fashion ads, create campaign assets and export approved work
          from your own brand workspace.
        </p>
        <div className="brand-toolbar">
          <Link
            className="brand-primary"
            href="/signup?next=%2Fbrands%2Fcampaigns"
          >
            Create a free brand workspace
          </Link>
          <Link className="brand-plain" href="/brands/demo">
            Try a sample export
          </Link>
        </div>
      </header>
      <BusinessPricing />
      <p className="brand-footnote">
        {brandBillingLive()
          ? "Prices are in US dollars. The workspace shows the final amount before you pay."
          : "This environment uses Stripe test checkout for approved testers. You can explore the sample studio for free."}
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
            "Use product images, logos, offers and model references you have commercial rights to use. Review generated garment details before publication and follow the selected model’s terms. AdRadar references link to the original advertiser.",
          ],
          [
            "Are there monitoring or advertising fees?",
            "Competitors refresh only when requested. The workspace quotes paid research and generation before you confirm. WearBrief does not buy media or publish paid ads for you.",
          ],
          [
            "Which files will I receive?",
            "Both plans include editable layouts, PNG and JPEG exports, carousel cards, five-second video options and campaign ZIPs with approved assets, copy and a brief.",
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
