import { randomUUID } from "node:crypto";
import {
  businessOffer,
  type BrandPlan,
  type BusinessOfferId,
} from "@/lib/brands/plans";
import { studioOfferIds, type StudioOffer } from "@/lib/brands/studio-plans";
import { BusinessOfferCards, type OfferSummary } from "./BusinessOfferCards";

type WorkspaceCheckout = {
  workspaceId: string;
  owner: boolean;
  allowed: boolean;
  live: boolean;
  activeTier?: BrandPlan | null;
  activeOffer: BusinessOfferId | null;
};

export function BusinessPricing({
  checkout,
  selected,
}: {
  checkout?: WorkspaceCheckout;
  selected?: StudioOffer;
}) {
  const offers = studioOfferIds.map(
    (id): OfferSummary => ({
      id,
      ready:
        !checkout ||
        Boolean(
          checkout.owner &&
            checkout.allowed &&
            businessOffer(id, checkout.live).priceId,
        ),
      requestKey: checkout ? randomUUID() : undefined,
    }),
  );
  return (
    <BusinessOfferCards
      key={selected}
      offers={offers}
      selected={selected}
      workspaceId={checkout?.workspaceId}
      activeTier={checkout?.activeOffer ? checkout.activeTier : null}
      activeOffer={checkout?.activeOffer}
      testCheckout={checkout?.live === false}
    />
  );
}
