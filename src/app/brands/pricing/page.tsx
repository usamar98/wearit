import { BrandPageSchema } from "@/components/brands/BrandPageSchema";
import Link from "next/link";
import { FoundingPackages } from "@/components/brands/FoundingPackages";
import { brandMetadata } from "@/lib/brands/marketing";
import { brandBillingLive } from "@/lib/brands/billing-mode";
export const generateMetadata = () => brandMetadata("/brands/pricing");
export default function Pricing() {
  return (
    <div className="brand-wrap brand-section">
      <BrandPageSchema page="/brands/pricing" />
      <Link href="/brands">WearBrief for Brands</Link>
      <header className="brand-intro">
        <p className="brand-kicker">Founding packages</p>
        <h1>Choose your campaign package.</h1>
        <p>
          Choose a finite credit pack for one year of software access.
          Generation and research have separate balances. Re-editing a layout
          and resizing an approved image cost zero generation credits.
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
      <FoundingPackages />
      <p className="brand-footnote">
        {brandBillingLive()
          ? "Prices are in US dollars. The workspace shows the final amount before you pay."
          : "This environment uses Stripe test checkout for approved testers. You can explore the sample studio for free."}
      </p>
      <section className="brand-faq brand-section">
        <h2>What your package covers</h2>
        {[
          [
            "When do credits expire?",
            "Software access and remaining credits expire 365 days after confirmed payment. Within that period you can save drafts, review your balance and download approved work.",
          ],
          [
            "What happens when credits run out?",
            "The studio stops paid requests when a balance or provider limit is reached. Editing existing layouts costs zero generation credits. Standalone top-ups are unavailable. An additional founding purchase has its own credit allowance and expiry.",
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
            "Every package includes editable layouts and approved PNG and JPEG exports. Pro and Max add carousel cards, five-second video options and campaign ZIPs with campaign copy, assets and a brief.",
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
