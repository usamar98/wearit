import Link from "next/link";
import { BusinessPricing } from "@/components/brands/BusinessPricing";
import { AccountShell } from "@/lib/platform/account-ui";

export const metadata = {
  title: "Business pricing",
  description: "View WearBrief studio membership prices and payment terms for AI fashion photography and video generation.",
  alternates: { canonical: "/brands/pricing" },
};

export default function BusinessPrices() {
  return <AccountShell label="WearBrief" title="Business pricing">
    <p>Use one campaign for on-model photography, short videos and creator ads with speech and subtitles. Review each generation’s cost before you start.</p>
    <p>Amounts are in US dollars. Stripe displays the total before you pay.</p>
    <div className="member-links"><Link href="/brands/billing">Manage business billing</Link><Link href="/billing">Personal billing</Link></div>
    <BusinessPricing />
  </AccountShell>;
}
