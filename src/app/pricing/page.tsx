import Link from "next/link";
import { Check } from "lucide-react";
import { plans } from "@/lib/platform/plans";
import "./pricing.css";

import { publicMetadata } from "@/lib/seo/metadata";
import { Structured } from "@/components/seo/structured";
export const metadata = publicMetadata("/pricing");
export default function Pricing() {
  return (
    <div className="page-shell prices">
      <Structured
        path="/pricing"
        crumbs={[
          { path: "/", label: "Home" },
          { path: "/pricing", label: "Pricing" },
        ]}
      />
      <nav aria-label="Breadcrumb">
        <Link href="/">Home</Link> / <span aria-current="page">Pricing</span>
      </nav>
      <p className="eyebrow">Membership</p>
      <h1>
        A plan for <i>your wardrobe.</i>
      </h1>
      <p>
        Explore with three free searches, choose a monthly fitting room, or buy
        a one-time pass for an occasion.
      </p>
      <div className="plans-grid">
        {plans.map((p) => (
          <article key={p.id} className={p.id === "basic" ? "plan-basic" : ""}>
            <h2>{p.name}</h2>
            <div className="price">
              <strong>${p.price}</strong>
              <span>
                {p.term === "forever"
                  ? "free"
                  : p.term === "one-time"
                    ? "one time"
                    : "/ " + p.term}
              </span>
            </div>
            <p>{p.description}</p>
            <ul>
              <li>
                <Check size={15} />
                {p.search} searches
                {["month", "year"].includes(p.term) ? " per month" : ""}
              </li>
              <li>
                <Check size={15} />
                {p.tryon
                  ? p.tryon +
                    " virtual try-ons" +
                    (["month", "year"].includes(p.term) ? " per month" : "")
                  : "3 saved looks"}
              </li>
            </ul>
            <Link
              className={"button " + (p.id === "basic" ? "" : "secondary")}
              href={p.id === "free" ? "/signup" : "/billing?plan=" + p.id}
            >
              {p.id === "free" ? "Start free" : "Choose " + p.name}
            </Link>
          </article>
        ))}
      </div>
      <section className="credit-terms">
        <h2>How credits work</h2>
        <p>
          One external shopping search uses one search credit. A single-garment
          generation uses one try-on credit. Complete outfits can require
          several searches. Review the expected usage before you submit.
        </p>
        <p>
          Monthly and annual subscriptions renew automatically until canceled in
          Billing. Recurring credits refresh monthly and expire at the end of
          each allowance period. Style Pass is a one-time purchase. Purchased
          credits are tracked separately. Retailer purchases, taxes and shipping
          are separate from WearBrief membership.
        </p>
        <Link href="/refunds" className="line-link">
          Review refund terms
        </Link>
      </section>
    </div>
  );
}
