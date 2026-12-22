import type { CatalogProduct } from "../../utils/campaign-recommendation";

/** Like Search's "similar": the same category, then shared details. The sample catalog has no orders. */
export function similarProducts(
  source: CatalogProduct,
  catalog: CatalogProduct[],
) {
  const shared = (product: CatalogProduct) =>
    Object.entries(source.attributes).filter(
      ([key, value]) => product.attributes[key] === value,
    ).length;
  return catalog
    .filter(
      (p) => p.category === source.category && p.productId !== source.productId,
    )
    .sort((a, b) => shared(b) - shared(a))
    .map((p) => p.productId);
}
