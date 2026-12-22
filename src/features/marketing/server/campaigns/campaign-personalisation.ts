import "server-only";

import { db } from "@/server/db";
import {
  firstNameOf,
  recommendFor,
  type GroupRecommendation,
  type PersonalOptions,
  type PersonalParts,
} from "../../utils/campaign-personalisation";
import { optional } from "../optional";
import {
  availableProduct,
  lookUpAll,
  relatedProducts,
} from "./campaign-catalog";
import { loadPurchases } from "./campaign-purchases";

// The personal parts of a campaign when it is sent (MAR-72). Reads only confirmed subscribers with a
// linked account. Nothing here calls an AI service: its suggestions were approved before.

/** A recommendation as the campaign stores it. */
export type ApprovedRecommendation = {
  sourceProductId: string;
  message: string;
  productIds: string[];
};

async function loadFirstNames() {
  const rows = await db.newsletterSubscriber.findMany({
    where: { status: "subscribed", customerId: { not: null } },
    select: {
      customerId: true,
      customer: { select: { user: { select: { name: true } } } },
    },
  });
  return new Map(
    rows.map((row) => [row.customerId!, firstNameOf(row.customer?.user.name)]),
  );
}

/** Loads what is needed first; the returned function then applies the campaign's own texts. */
async function loadRecommendations(planned: ApprovedRecommendation[]) {
  const purchases = await loadPurchases();
  const [available, similar] = await Promise.all([
    lookUpAll(
      planned.flatMap((group) => group.productIds),
      availableProduct,
    ),
    lookUpAll(
      [...purchases.values()].flatMap((customer) => customer.recent),
      (productId) => relatedProducts("similar", productId),
    ),
  ]);
  return (approved: ApprovedRecommendation[]) => {
    const groups = new Map<string, GroupRecommendation>(
      approved.map(({ sourceProductId, message, productIds }) => [
        sourceProductId,
        {
          sourceProductId,
          message,
          products: productIds.flatMap((id) => available.get(id) ?? []),
        },
      ]),
    );
    return new Map(
      [...purchases].map(([customerId, customer]) => [
        customerId,
        recommendFor(customer, groups, similar),
      ]),
    );
  };
}

/**
 * Looks up the personal parts of every reader at once. A part that cannot be read is left out. Call the
 * result with the campaign's recommendations as they are when it is sent.
 */
export async function loadPersonalParts(
  campaign: PersonalOptions & { recommendations: ApprovedRecommendation[] },
) {
  const [names, recommendations] = await Promise.all([
    campaign.greetByName ? optional("First names", loadFirstNames) : null,
    campaign.suggestProducts
      ? optional("Recommendations", () =>
          loadRecommendations(campaign.recommendations),
        )
      : null,
  ]);
  return (approved: ApprovedRecommendation[]) => {
    const recommended = recommendations?.(approved);
    return (customerId: string | null): PersonalParts =>
      customerId === null
        ? {}
        : {
            firstName: names?.get(customerId),
            ...recommended?.get(customerId),
          };
  };
}
