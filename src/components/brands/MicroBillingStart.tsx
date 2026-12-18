import { getLocale } from "@/lib/i18n/server";
export default async function MicroBillingStart({ plan }: { plan: string }) {
  const { t } = await getLocale();
  return (
    <form
      action="/api/brands/billing/workspace"
      method="post"
      className="member-form"
    >
      <p>
        {t("Set up your business billing account to view payment options.")}
      </p>
      <input type="hidden" name="plan" value={plan} />
      <button className="button">{t("Continue to billing")}</button>
    </form>
  );
}
