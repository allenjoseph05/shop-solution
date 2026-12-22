import "server-only";

import type { CatalogProduct } from "../../types/catalog-product";
import { searchProducts, type Vector } from "../../utils/product-search";
import { judgeSearches } from "../../utils/recommendation-checks";
import { buildSearchMessages } from "../../utils/recommendation-prompts";
import { askLlm } from "../ai/ask-llm";
import { embeddingVersion, embedTexts, searchText } from "../ai/embed-texts";
import { loadProductVectors } from "./product-embeddings";

export type CatalogSearch = { searches: string[]; products: CatalogProduct[] };

/**
 * Finds products that go with a purchase: the AI names what an owner needs, and a hybrid search finds
 * products for each need. Null when it is not set up or fails, so the caller uses its rules instead.
 * The provider sees product texts only.
 */
export async function searchCatalog(
  purchased: CatalogProduct,
  catalog: CatalogProduct[],
  loadVectors: (
    products: CatalogProduct[],
  ) => Promise<ReadonlyMap<string, Vector>> = loadProductVectors,
): Promise<CatalogSearch | null> {
  if (!embeddingVersion()) return null;
  const products = catalog.filter((p) => p.productId !== purchased.productId);
  const [needs, vectors] = await Promise.all([
    askLlm(
      (problems) => buildSearchMessages(purchased, problems),
      judgeSearches,
      { temperature: 0, timeoutMs: 8_000, attempts: 1 },
    ),
    loadVectors(products),
  ]);
  if (!needs.ok) return null;
  const searches = needs.value;
  const wanted = await embedTexts(searches.map(searchText), 5_000);
  return {
    searches,
    products: searchProducts(
      products,
      vectors,
      searches.map((text, i) => ({ text, vector: wanted[i] })),
    ),
  };
}
