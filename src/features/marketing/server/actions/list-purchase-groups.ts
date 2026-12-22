import "server-only";

import { MAX_RECOMMENDATION_GROUPS } from "../../schemas/campaign.schema";
import { ok } from "../../utils/http";
import { loadProductNames } from "../campaigns/campaign-products";
import { loadPurchases } from "../campaigns/campaign-purchases";
import { asManager } from "./api-handlers";
import { countRecipients } from "./list-campaigns";

/** Confirmed subscribers by the product they last bought, the largest groups first. Only numbers, no people. */
export async function listPurchaseGroups() {
  const [purchases, subscribers] = await Promise.all([
    loadPurchases(),
    countRecipients(),
  ]);
  const sizes = new Map<string, number>();
  for (const { recent } of purchases.values())
    if (recent.length) sizes.set(recent[0], (sizes.get(recent[0]) ?? 0) + 1);
  const largest = [...sizes]
    .sort(([a, x], [b, y]) => y - x || (a < b ? -1 : 1))
    .slice(0, MAX_RECOMMENDATION_GROUPS);
  const names = await loadProductNames(largest.map(([productId]) => productId));
  return {
    groups: largest.map(([productId, customers]) => ({
      productId,
      name: names.get(productId) ?? productId,
      customers,
    })),
    customersWithPurchase: [...sizes.values()].reduce((sum, n) => sum + n, 0),
    subscribers,
  };
}

// GET /campaigns/purchase-groups
export function listPurchaseGroupsHandler(request: Request) {
  return asManager(request, "promotions:read", async () =>
    ok(await listPurchaseGroups()),
  );
}
