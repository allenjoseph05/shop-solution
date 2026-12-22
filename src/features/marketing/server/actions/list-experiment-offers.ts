import "server-only";

import { listDiscoveryOffers } from "@/features/marketplace/server";
import { experimentOfferQuerySchema } from "../../schemas/experiment.schema";
import { fail, invalidInput, ok } from "../../utils/http";
import { eligiblePromotions, toOfferDto } from "../experiment-offers";
import { asManager } from "./api-handlers";

const MAX_OFFERS = 20;

/** Public offers whose name contains `q` or whose product or offer ID starts with it, by name, with their promotions. */
export async function listExperimentOffers(q: string) {
  const needle = q.toLowerCase();
  const offers = (await listDiscoveryOffers("public"))
    .filter(
      (offer) =>
        offer.name.toLowerCase().includes(needle) ||
        offer.productId.toLowerCase().startsWith(needle) ||
        offer.offerId.toLowerCase().startsWith(needle),
    )
    .sort(
      (a, b) =>
        a.name.localeCompare(b.name, "en") ||
        a.offerId.localeCompare(b.offerId),
    )
    .slice(0, MAX_OFFERS);
  const promotions = await eligiblePromotions(offers, new Date());
  return offers.map((offer) => ({
    ...toOfferDto(offer),
    promotions: promotions.get(offer.offerId) ?? [],
  }));
}

// GET /experiments/offers?q=
export function listExperimentOffersHandler(request: Request) {
  return asManager(request, "promotions:read", async () => {
    const input = experimentOfferQuerySchema.safeParse(
      Object.fromEntries(new URL(request.url).searchParams),
    );
    if (!input.success) return invalidInput(input.error);
    try {
      return ok(await listExperimentOffers(input.data.q));
    } catch (error) {
      console.error("[marketing] listExperimentOffers failed", error);
      return fail(
        503,
        "catalog_unavailable",
        "The product catalog is not available right now.",
      );
    }
  });
}
