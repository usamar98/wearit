import Link from "next/link";
import { FoundingPackages } from "@/components/brands/FoundingPackages";
import { brandMetadata } from "@/lib/brands/marketing";
export const generateMetadata = () => brandMetadata("/brands/pricing");
export default function Pricing() {
  return (
    <div className="brand-wrap brand-section">
      <Link href="/brands">WearIt for Brands</Link>
      <header className="brand-intro">
        <p className="brand-kicker">Founding packages</p>
        <h1>A campaign studio for your brand.</h1>
        <p>
          Choose a finite credit pack for one year of software access.
          Generation and research have separate balances. Re-editing a layout
          and resizing an approved image cost zero generation credits.
        </p>
      </header>
      <FoundingPackages />
      <p className="brand-footnote">
        Business checkout currently uses Stripe test mode. No live payments are
        collected. Paid provider work requires configured credentials, a
        verified cost estimate and sufficient budget.
      </p>
      <Link href="/brands/demo">
        Try the sample editor and export a campaign
      </Link>
    </div>
  );
}
