import Link from "next/link";
import { settings } from "@/lib/outfits/server";
export const dynamic = "force-dynamic";
export const metadata = {
  title: "Outfit planner pricing",
  alternates: { canonical: "/pricing" },
};
export default function Pricing() {
  const pass = settings().pass;
  return (
    <section className="wb-wrap wb-page">
      <p className="wb-label">
        <span />
        Pricing
      </p>
      <h1>
        Start <i>for free.</i>
      </h1>
      <div className="wb-columns">
        <div className="wb-box">
          <h2>Outfit planner · $0</h2>
          <p>
            Set a spending limit, plan one outfit, swap pieces and download a
            shopping list. Use the calculator without signing in. Photo and
            store searches depend on availability and daily limits.
          </p>
          <Link className="wb-btn" href="/create">
            Plan an outfit →
          </Link>
        </div>
        <div className="wb-box">
          <h2>{pass ? "Look Pass · $7" : "Existing customers"}</h2>
          {pass && (
            <p>
              Two additional looks and two AI garment previews for one occasion.
              One payment, no renewal. Offered only for supported outfits.
              Clothing is purchased separately.
            </p>
          )}
          <p>
            Already have a plan? Manage your{" "}
            <Link href="/billing">personal billing</Link> or{" "}
            <Link href="/brands/billing">business billing</Link>.
          </p>
          <Link href="/contact" className="wb-small-link">
            Contact support →
          </Link>
        </div>
      </div>
    </section>
  );
}
