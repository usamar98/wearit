"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { BusinessOfferId } from "@/lib/brands/plans";

export type OfferSummary = {
  id: BusinessOfferId;
  price: string;
  ready: boolean;
  requestKey?: string;
};

type Props = {
  lifetime: OfferSummary;
  monthly: OfferSummary;
  yearly: OfferSummary;
  lifetimeInitiallyOpen: boolean;
  cutover: number;
  lastLifetimeDay: string;
  firstSubscriptionDay: string;
  workspaceId?: string;
  activeOffer?: BusinessOfferId | null;
  testCheckout: boolean;
};

function Features() {
  return (
    <ul>
      <li>One brand workspace with a product library and brand kit</li>
      <li>AdRadar research and saved campaign references</li>
      <li>Product photography, video ads and editable carousels</li>
      <li>Campaign ZIPs with approved assets and ad copy</li>
    </ul>
  );
}

export function BusinessOfferCards({
  lifetime, monthly, yearly, lifetimeInitiallyOpen, cutover, lastLifetimeDay,
  firstSubscriptionDay, workspaceId, activeOffer, testCheckout,
}: Props) {
  const [lifetimeOpen, setLifetimeOpen] = useState(lifetimeInitiallyOpen);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const sync = () => {
      clearTimeout(timer);
      const remaining = cutover - Date.now();
      setLifetimeOpen(remaining > 0);
      if (remaining > 0) timer = setTimeout(sync, Math.min(remaining, 2_147_483_647));
    };
    timer = setTimeout(sync, 0);
    window.addEventListener("pageshow", sync);
    document.addEventListener("visibilitychange", sync);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("pageshow", sync);
      document.removeEventListener("visibilitychange", sync);
    };
  }, [cutover]);

  function action(offer: OfferSummary, open: boolean, label: string) {
    if (!open || !offer.ready || activeOffer) {
      let disabledLabel = label;
      if (activeOffer === offer.id) disabledLabel = "Your current plan";
      else if (open && !activeOffer && !offer.ready) disabledLabel = "Checkout unavailable";
      return <button type="button" className="brand-primary" disabled>{disabledLabel}</button>;
    }
    if (!workspaceId) {
      return <Link className="brand-primary" prefetch={false} href={`/brands/billing?plan=${offer.id}#offer-${offer.id}`}>{label}</Link>;
    }
    return (
      <form method="post" action="/api/brands/billing/checkout">
        <input type="hidden" name="workspaceId" value={workspaceId} />
        <input type="hidden" name="plan" value={offer.id} />
        <input type="hidden" name="key" value={offer.requestKey} />
        <button className="brand-primary" type="submit">
          {testCheckout ? label + " (test checkout)" : label}
        </button>
      </form>
    );
  }
  return (
    <section className="brand-prices" aria-label="Business plans">
      <article id="offer-lifetime" aria-label="Lifetime access">
        <h3>Lifetime access</h3>
        <p className="brand-price">{lifetime.price} <small>one time</small></p>
        <p role="status">{lifetimeOpen
          ? `Start checkout by the end of ${lastLifetimeDay} (Pakistan time).`
          : `The lifetime offer closed on ${lastLifetimeDay} (Pakistan time).`}</p>
        <Features />
        <div className="brand-offer-action">{action(lifetime, lifetimeOpen, "Choose lifetime access")}</div>
      </article>
      <article aria-label="Business subscription">
        <h3>Business subscription</h3>
        <p role="status">{lifetimeOpen
          ? `Subscriptions open on ${firstSubscriptionDay} (Pakistan time).`
          : "Subscriptions are open. Choose how often you pay."}</p>
        <Features />
        <p>Renews automatically until canceled.</p>
        <div className="brand-payment-options">
          <div id="offer-monthly">
            <p className="brand-price">{monthly.price} <small>/ month</small></p>
            {action(monthly, !lifetimeOpen, "Choose monthly")}
          </div>
          <div id="offer-yearly">
            <p className="brand-price">{yearly.price} <small>/ year</small></p>
            {action(yearly, !lifetimeOpen, "Choose yearly")}
          </div>
        </div>
      </article>
    </section>
  );
}
