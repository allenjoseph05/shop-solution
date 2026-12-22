import "server-only";

import { db } from "@/server/db";
import { fail } from "../utils/http";

// The products in a campaign's recommendations. Names are read when shown, never copied.

type Group = { sourceProductId: string; productIds: string[] };

const idsOf = (groups: Group[]) => [
  ...new Set(
    groups.flatMap((group) => [group.sourceProductId, ...group.productIds]),
  ),
];

/** Names by product id, also of products that are no longer sold. */
export async function loadProductNames(productIds: string[]) {
  if (!productIds.length) return new Map<string, string>();
  const products = await db.product.findMany({
    where: { id: { in: productIds } },
    select: { id: true, name: true },
  });
  return new Map(products.map(({ id, name }) => [id, name]));
}

export const productNames = (groups: Group[]) =>
  loadProductNames(idsOf(groups));

/** Product ids that do not exist. A sold-out product is fine: it is left out when the campaign is sent. */
export async function findUnknownProducts(groups: Group[] = []) {
  const names = await productNames(groups);
  return idsOf(groups).filter((productId) => !names.has(productId));
}

export const unknownProducts = (productIds: string[]) =>
  fail(400, "invalid_input", "The request is not valid.", {
    recommendations: [`Unknown product: ${productIds.join(", ")}.`],
  });
