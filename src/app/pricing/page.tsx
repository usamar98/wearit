import { getLocale } from "@/lib/i18n/server";
import Link from "next/link";
import { settings } from "@/lib/outfits/server";
export const dynamic = "force-dynamic";
export const metadata = {
  title: "Outfit planner pricing",
  alternates: { canonical: "/pricing" },
};
export default async function Pricing() {
  const { t: tr } = await getLocale();
  const pass = settings().pass;
  return (
    <section className="wb-wrap wb-page">
      <p className="wb-label">
        <span />
        {tr("Pricing")}
      </p>
      <h1>
        {tr("Start")} <i>{tr("for free.")}</i>
      </h1>
      <div className="wb-columns">
        <div className="wb-box">
          <h2>{tr("Outfit planner · $0")}</h2>
          <p>
            {tr(
              "Set a spending limit, plan one outfit, swap pieces and download a shopping list. Use the calculator without signing in. Photo and store searches depend on availability and daily limits.",
            )}
          </p>
          <Link className="wb-btn" href="/create">
            {tr("Plan an outfit →")}
          </Link>
        </div>
        <div className="wb-box">
          <h2>{pass ? tr("Look Pass · $7") : tr("Existing customers")}</h2>
          {pass && (
            <p>
              {tr(
                "Two additional looks and two AI garment previews for one occasion. One payment, no renewal. Offered only for supported outfits. Clothing is purchased separately.",
              )}
            </p>
          )}
          <p>
            {tr("Already have a plan? Manage your")}{" "}
            <Link href="/billing">{tr("personal billing")}</Link> {tr("or")}{" "}
            <Link href="/brands/billing">{tr("business billing")}</Link>.
          </p>
          <Link href="/contact" className="wb-small-link">
            {tr("Contact support →")}
          </Link>
        </div>
      </div>
    </section>
  );
}
