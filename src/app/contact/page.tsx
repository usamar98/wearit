import { getLocale } from "@/lib/i18n/server";
import Link from "next/link";
import { supportEmail } from "@/lib/policies";

export const metadata = { title: "Contact support" };

export default async function Contact() {
  const { t: tr } = await getLocale();
  const email = supportEmail;
  return (
    <section className="page-shell">
      <h1>{tr("WearBrief support")}</h1>
      <p>
        {tr(
          "For an undelivered Look Pass, include your receipt reference and the date of payment. Please leave out card numbers and personal photos.",
        )}
      </p>
      <p>
        {tr("Manage your")}{" "}
        <Link href="/account/settings">{tr("account settings")}</Link>{" "}
        {tr("or open")} <Link href="/billing">{tr("billing")}</Link>{" "}
        {tr("to review your membership.")}
      </p>
      {email && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && (
        <p>
          {tr("For help, email")} <a href={"mailto:" + email}>{email}</a>.
        </p>
      )}
    </section>
  );
}
