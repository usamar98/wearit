import Link from "next/link";
import { BusinessPricing } from "@/components/brands/BusinessPricing";
import { AccountShell } from "@/lib/platform/account-ui";

export const metadata = {
  title: "Business pricing",
  description: "View WearBrief business membership prices and payment terms.",
  alternates: { canonical: "/brands/pricing" },
};

export default function BusinessPrices() {
  return <AccountShell label="WearBrief" title="Business pricing">
    <p>Amounts are in US dollars. Stripe displays the total before you pay.</p>
    <div className="member-links"><Link href="/brands/billing">Manage business billing</Link><Link href="/billing">Personal billing</Link></div>
    <BusinessPricing />
  </AccountShell>;
}
