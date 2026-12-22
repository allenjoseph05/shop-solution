import "server-only";

import { z } from "zod";
import { getOffer, MarketplaceError } from "@/features/marketplace/server";
import { handleDiscoveryRequest } from "@/features/search-recommendations/server";
import { db } from "@/server/db";
import { fromMinor, toJson } from "../utils/money";
import { listActivePromotions } from "./repositories/promotion-repository";
import {
  promotionDiscount,
  type RulePromotion,
} from "./services/discount-rules";

// What an AI-assisted experiment (MAR-71) needs from the catalog. Read-only, and only through the public
// interfaces of Marketplace and Search & Recommendations.

export type CatalogOffer = Awaited<ReturnType<typeof getOffer>>;

/** The offer if customers can buy it now, otherwise null. */
export async function findPublicOffer(offerId: string) {
  try {
    return await getOffer(offerId);
  } catch (error) {
    if (error instanceof MarketplaceError && error.status === 404) return null;
    throw error;
  }
}

export function toOfferDto(offer: CatalogOffer) {
  return {
    offerId: offer.offerId,
    productId: offer.productId,
    name: offer.name,
    price: toJson(fromMinor(offer.priceMinor)),
    priceVaries: offer.maximumPriceMinor > offer.priceMinor,
    currency: offer.currency,
    availability: offer.availability,
    imageUrl: offer.images[0]?.imageUrl ?? null,
    productUrl: `/products/${encodeURIComponent(offer.productId)}`,
  };
}

function toPromotionDto(promotion: RulePromotion) {
  return {
    promotionId: promotion.id,
    name: promotion.name,
    label:
      promotion.type === "percent"
        ? `${promotion.value} % off`
        : `EUR ${Number(promotion.value).toFixed(2)} off`,
    validTo: promotion.validTo?.toISOString() ?? null,
  };
}

/** Per offer, the live automatic promotions that lower its price (the checkout rules decide). */
export async function eligiblePromotions(offers: CatalogOffer[], now: Date) {
  const [promotions, categories] = await Promise.all([
    listActivePromotions(now),
    db.category.findMany({
      where: { slug: { in: [...new Set(offers.map((o) => o.categorySlug))] } },
      select: { id: true, slug: true },
    }),
  ]);
  const categoryIds = new Map(categories.map((c) => [c.slug, c.id]));
  return new Map(
    offers.map((offer) => {
      const cart = {
        currency: offer.currency,
        items: [
          {
            productId: offer.productId,
            categoryId: categoryIds.get(offer.categorySlug),
            unitPrice: fromMinor(offer.priceMinor).toNumber(),
            quantity: 1,
          },
        ],
      };
      return [
        offer.offerId,
        promotions
          .filter((p) => promotionDiscount(p, cart, now)?.discountTotal.gt(0))
          .map(toPromotionDto),
      ] as const;
    }),
  );
}

/**
 * The live product and promotion of an experiment, or why it cannot be used. A promotion that ended
 * also stops the experiment, because its messages may mention it.
 */
export async function loadExperimentOffer(
  offerId: string,
  promotionId: string | null | undefined,
  now = new Date(),
) {
  const offer = await findPublicOffer(offerId);
  if (!offer) return { ok: false, reason: "offer_not_found" } as const;
  if (!promotionId) return { ok: true, offer, promotion: null } as const;
  const promotion = (await eligiblePromotions([offer], now))
    .get(offer.offerId)
    ?.find((p) => p.promotionId === promotionId);
  return promotion
    ? ({ ok: true, offer, promotion } as const)
    : ({ ok: false, reason: "promotion_not_eligible" } as const);
}

const relatedSchema = z.object({
  data: z.object({ items: z.array(z.object({ name: z.string() })) }),
});

/** Names of products bought together with this one. Optional: empty when there is no evidence. */
export async function relatedProductNames(productId: string) {
  try {
    const query = new URLSearchParams({ productId, limit: "3" });
    const response = await handleDiscoveryRequest(
      "also-bought",
      new Request(
        `http://localhost/api/v1/recommendations/also-bought?${query}`,
      ),
    );
    if (!response.ok) return [];
    const body = relatedSchema.safeParse(await response.json());
    return body.success ? body.data.data.items.map((item) => item.name) : [];
  } catch {
    return [];
  }
}
