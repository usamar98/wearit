"use client";

import Link from "next/link";
import { useState } from "react";
import { Check } from "lucide-react";
import type { BrandPlan, BusinessOfferId } from "@/lib/brands/plans";
import {
  studioPlans,
  studioOffer,
  type StudioOffer,
} from "@/lib/brands/studio-plans";
import { useLocale } from "@/components/Locale";
import s from "./studio-pricing.module.css";

export type OfferSummary = {
  id: StudioOffer;
  ready: boolean;
  requestKey?: string;
};

type Props = {
  offers: OfferSummary[];
  selected?: StudioOffer;
  workspaceId?: string;
  activeTier?: BrandPlan | null;
  activeOffer?: BusinessOfferId | null;
  testCheckout: boolean;
};

export function BusinessOfferCards({
  offers,
  selected,
  workspaceId,
  activeTier,
  activeOffer,
  testCheckout,
}: Props) {
  const { locale, t } = useLocale();
  const [annual, setAnnual] = useState(
    selected ? selected.endsWith("_yearly") : activeOffer === "yearly",
  );
  const currency = new Intl.NumberFormat(locale, {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  });
  function action(offer: OfferSummary) {
    const plan = studioOffer(offer.id);
    const label = t("Choose {plan}", { plan: plan.name });
    if (activeOffer || !offer.ready) {
      return (
        <button type="button" disabled>
          {activeOffer
            ? activeTier === plan.tier && activeOffer === plan.period
              ? t("Your current plan")
              : t("Membership active")
            : t("Checkout unavailable")}
        </button>
      );
    }
    if (!workspaceId) {
      return (
        <Link
          prefetch={false}
          href={`/brands/billing?plan=${offer.id}#offer-${offer.id}`}
        >
          {label}
        </Link>
      );
    }
    return (
      <form method="post" action="/api/brands/billing/checkout">
        <input type="hidden" name="workspaceId" value={workspaceId} />
        <input type="hidden" name="plan" value={offer.id} />
        <input type="hidden" name="key" value={offer.requestKey} />
        <button type="submit">
          {label}
          {testCheckout && " " + t("(test checkout)")}
        </button>
      </form>
    );
  }
  return (
    <section className={s.plans} aria-label={t("Business plans")}>
      <header>
        <h2>{t("Studio plans")}</h2>
        <div role="group" aria-label={t("Billing frequency")}>
          <button
            type="button"
            aria-pressed={!annual}
            onClick={() => setAnnual(false)}
          >
            {t("Monthly")}
          </button>
          <button
            type="button"
            aria-pressed={annual}
            onClick={() => setAnnual(true)}
          >
            {t("Yearly")} · {t("2 months free")}
          </button>
        </div>
      </header>
      <div className={s.cards}>
        {studioPlans.map((tier) => {
          const id = `${tier.id}_${annual ? "yearly" : "monthly"}` as const;
          const offer = offers.find((o) => o.id === id)!;
          const price = studioOffer(id).cents / 100;
          return (
            <article
              key={id}
              id={"offer-" + id}
              aria-label={tier.name}
              data-featured={tier.id === "pro"}
              data-selected={selected === id}
            >
              <h3>{tier.name}</h3>
              <div className={s.price} aria-live="polite">
                <strong>{currency.format(price)}</strong>
                {annual ? t("per year") : t("per month")}
              </div>
              {annual && (
                <span>
                  {t("Save {amount} a year", {
                    amount: currency.format(tier.monthly * 2),
                  })}
                </span>
              )}
              <ul>
                {tier.features.map((feature) => (
                  <li key={feature}>
                    <Check size={15} aria-hidden />
                    {t(feature)}
                  </li>
                ))}
              </ul>
              {action(offer)}
            </article>
          );
        })}
      </div>
      <p>
        {t(
          "Prices in USD. Plans renew automatically until canceled. Usage allowances reset monthly.",
        )}
      </p>
    </section>
  );
}
