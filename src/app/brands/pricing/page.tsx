import { getLocale } from "@/lib/i18n/server";
import Link from "next/link";
import { BusinessPricing } from "@/components/brands/BusinessPricing";
import { AccountShell } from "@/lib/platform/account-ui";

export async function generateMetadata() {
  const { t } = await getLocale();
  return {
    title: t("Business pricing"),
    description: t(
      "View WearBrief studio membership prices and payment terms for AI fashion photography and video generation.",
    ),
    alternates: { canonical: "/brands/pricing" },
  };
}

export default async function BusinessPrices() {
  const { t } = await getLocale();
  return (
    <AccountShell label="WearBrief" title={t("Business pricing")}>
      <p>
        {t(
          "Use one campaign for on-model photography, short videos and creator ads with speech and subtitles. Review each generation’s cost before you start.",
        )}
      </p>
      <p>
        {t(
          "Amounts are in US dollars. Stripe displays the total before you pay.",
        )}
      </p>
      <div className="member-links">
        <Link href="/brands/billing">{t("Manage business billing")}</Link>
        <Link href="/billing">{t("Personal billing")}</Link>
      </div>
      <BusinessPricing />
    </AccountShell>
  );
}
