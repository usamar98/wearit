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
  initialSecondsLeft: number;
  cutover: number;
  lastLifetimeDay: string;
  firstSubscriptionDay: string;
  workspaceId?: string;
  activeOffer?: BusinessOfferId | null;
  testCheckout: boolean;
};

export function BusinessOfferCards({
  lifetime, monthly, yearly, initialSecondsLeft, cutover, lastLifetimeDay,
  firstSubscriptionDay, workspaceId, activeOffer, testCheckout,
}: Props) {
  const [lifetimeOpen, setLifetimeOpen] = useState(initialSecondsLeft > 0);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const sync = () => {
      clearTimeout(timer);
      const remaining = cutover - Date.now();
      setLifetimeOpen(remaining > 0);
      if (remaining > 0 && !document.hidden)
        timer = setTimeout(sync, Math.min(remaining, 2_147_483_647));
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
      return <button type="button" className="button secondary" disabled>{disabledLabel}</button>;
    }
    if (!workspaceId) {
      return <Link className="button secondary" prefetch={false} href={`/brands/billing?plan=${offer.id}#offer-${offer.id}`}>{label}</Link>;
    }
    return (
      <form method="post" action="/api/brands/billing/checkout">
        <input type="hidden" name="workspaceId" value={workspaceId} />
        <input type="hidden" name="plan" value={offer.id} />
        <input type="hidden" name="key" value={offer.requestKey} />
        <button className="button secondary" type="submit">
          {testCheckout ? label + " (test checkout)" : label}
        </button>
      </form>
    );
  }
  return (
    <section className="member-grid" aria-label="Business plans">
      <article id="offer-lifetime" className="member-stat" aria-label="Lifetime access">
        <h2>Lifetime access</h2>
        <p><strong>{lifetime.price}</strong>One payment</p>
        <p role="status">{lifetimeOpen
          ? `Start checkout by the end of ${lastLifetimeDay}.`
          : `The lifetime offer closed on ${lastLifetimeDay}.`}</p>
        <div className="member-links">{action(lifetime, lifetimeOpen, "Choose lifetime access")}</div>
      </article>
      <article className="member-stat" aria-label="Business subscription">
        <h2>Business subscription</h2>
        <p><strong>{monthly.price}</strong>per month or {yearly.price} per year</p>
        <p role="status">{lifetimeOpen
          ? `Subscriptions open on ${firstSubscriptionDay}.`
          : "Subscriptions are open. Choose how often you pay."}</p>
        <p>Renews automatically until canceled.</p>
        <div className="member-links">
          <div id="offer-monthly">
            {action(monthly, !lifetimeOpen, "Choose monthly")}
          </div>
          <div id="offer-yearly">
            {action(yearly, !lifetimeOpen, "Choose yearly")}
          </div>
        </div>
      </article>
    </section>
  );
}
