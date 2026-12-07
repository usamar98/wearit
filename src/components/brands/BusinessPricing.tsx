import { randomUUID } from "node:crypto";
import { connection } from "next/server";
import { businessCutoverMs, businessOffer, businessOfferSecondsLeft, type BusinessOfferId } from "@/lib/brands/plans";
import { BusinessOfferCards, type OfferSummary } from "./BusinessOfferCards";

type WorkspaceCheckout = {
  workspaceId: string;
  owner: boolean;
  allowed: boolean;
  live: boolean;
  activeOffer: BusinessOfferId | null;
};

export async function BusinessPricing({ checkout }: { checkout?: WorkspaceCheckout }) {
  await connection();
  const currency = new Intl.NumberFormat("en-US", {
    style: "currency", currency: "USD", maximumFractionDigits: 0,
  });
  const date = new Intl.DateTimeFormat("en-US", {
    dateStyle: "long", timeZone: "Asia/Karachi",
  });
  function summary(id: BusinessOfferId): OfferSummary {
    const offer = businessOffer(id);
    return {
      id,
      price: currency.format(offer.cents / 100),
      ready: !checkout || Boolean(checkout.owner && checkout.allowed && offer.priceId),
      requestKey: checkout ? randomUUID() : undefined,
    };
  }
  return (
    <BusinessOfferCards
      lifetime={summary("lifetime")} monthly={summary("monthly")} yearly={summary("yearly")}
      initialSecondsLeft={businessOfferSecondsLeft()}
      cutover={businessCutoverMs}
      lastLifetimeDay={date.format(businessCutoverMs - 1)}
      firstSubscriptionDay={date.format(businessCutoverMs)}
      workspaceId={checkout?.workspaceId}
      activeOffer={checkout?.activeOffer}
      testCheckout={checkout?.live === false}
    />
  );
}
