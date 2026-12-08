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

function Features() {
  return (
    <ul>
      <li>One brand workspace with a product library and brand kit</li>
      <li>AdRadar research and saved campaign references</li>
      <li>Product photography, video ads and editable carousels</li>
      <li>Reusable brand models and multi-garment outfit shoots</li>
      <li>Talking ads, photo reframing, motion transfer and video upscaling</li>
      <li>Campaign ZIPs with approved assets and ad copy</li>
    </ul>
  );
}

function OfferCountdown({ label, seconds }: { label: string; seconds: number }) {
  if (seconds === 0) return null;
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor(seconds / 3600) % 24;
  const minutes = Math.floor(seconds / 60) % 60;
  const pad = (value: number) => String(value).padStart(2, "0");
  return (
    <div className="brand-countdown" role="timer" aria-label={label}>
      <span className="brand-countdown-label" aria-hidden="true">{label}</span>
      <time dateTime={`PT${seconds}S`}>
        {pad(days)}d {pad(hours)}h {pad(minutes)}m {pad(seconds % 60)}s
      </time>
    </div>
  );
}

export function BusinessOfferCards({
  lifetime, monthly, yearly, initialSecondsLeft, cutover, lastLifetimeDay,
  firstSubscriptionDay, workspaceId, activeOffer, testCheckout,
}: Props) {
  const [secondsLeft, setSecondsLeft] = useState(initialSecondsLeft);
  const lifetimeOpen = secondsLeft > 0;
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const sync = () => {
      clearTimeout(timer);
      const remaining = cutover - Date.now();
      setSecondsLeft(Math.max(0, Math.ceil(remaining / 1000)));
      if (remaining > 0 && !document.hidden)
        timer = setTimeout(sync, remaining % 1000 || 1000);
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
        <div className="brand-price-row">
          <p className="brand-price">
            <span className="brand-lifetime-amounts">
              {lifetimeOpen && <s><span className="sr-only">Reference price </span>$199</s>}
              <span><span className="sr-only">Lifetime price </span>{lifetime.price}</span>
            </span>{" "}<small>one time</small>
          </p>
          <OfferCountdown label="Offer ends in" seconds={secondsLeft} />
        </div>
        <p role="status">{lifetimeOpen
          ? `Start checkout by the end of ${lastLifetimeDay}.`
          : `The lifetime offer closed on ${lastLifetimeDay}.`}</p>
        <Features />
        <div className="brand-offer-action">{action(lifetime, lifetimeOpen, "Choose lifetime access")}</div>
      </article>
      <article aria-label="Business subscription">
        <h3>Business subscription</h3>
        <div className="brand-price-row">
          <div>
            <p className="brand-price">{monthly.price} <small>/ month</small></p>
            <p className="brand-annual-price">or {yearly.price} / year</p>
          </div>
          <OfferCountdown label="Starts in" seconds={secondsLeft} />
        </div>
        <p role="status">{lifetimeOpen
          ? `Subscriptions open on ${firstSubscriptionDay}.`
          : "Subscriptions are open. Choose how often you pay."}</p>
        <Features />
        <p>Renews automatically until canceled.</p>
        <div className="brand-payment-options">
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
