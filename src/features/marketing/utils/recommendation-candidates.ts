import type { CatalogProduct } from "../types/catalog-product";

// Which products the AI may choose from for a campaign (MAR-72).

/** Keeps the prompt small: about 2,500 tokens. */
export const MAX_CANDIDATES = 100;

/** A product the model may choose, under a short id that it cannot confuse with another. */
export type Candidate = {
  id: string;
  product: CatalogProduct;
  /** The same customers bought both. */
  boughtTogether: boolean;
};

/**
 * The products to choose from when the product search (MAR-73) is off or fails, without the purchased one.
 * Products bought together with it and similar ones always take part. The other places go round the
 * categories in turn, so that a large category cannot push out the rest of a big catalog.
 */
export function selectCandidates(
  sourceProductId: string,
  catalog: CatalogProduct[],
  related: { boughtTogether: string[]; similar: string[] },
): Candidate[] {
  const products = new Map(
    catalog
      .filter((product) => product.productId !== sourceProductId)
      .map((product) => [product.productId, product]),
  );
  const first = [...related.boughtTogether, ...related.similar].flatMap(
    (id) => products.get(id) ?? [],
  );
  const byCategory = Map.groupBy(products.values(), (p) => p.category);
  const longest = Math.max(0, ...[...byCategory.values()].map((c) => c.length));
  const inTurn = Array.from({ length: longest }, (_, i) =>
    [...byCategory.values()].flatMap((category) => category[i] ?? []),
  ).flat();
  return toCandidates(
    [...new Set([...first, ...inTurn])].slice(0, MAX_CANDIDATES),
    related.boughtTogether,
  );
}

export function toCandidates(
  products: CatalogProduct[],
  boughtTogether: string[],
): Candidate[] {
  const together = new Set(boughtTogether);
  return products.map((product, index) => ({
    id: `P${index + 1}`,
    product,
    boughtTogether: together.has(product.productId),
  }));
}
