import { embedTexts } from "../../server/embed-texts";
import type { CatalogProduct } from "../../utils/campaign-recommendation";
import { productText, type Vector } from "../../utils/product-search";

const BATCH = 100;
const PARALLEL = 4;

/** The vectors of an evaluation's products, without the database. */
export async function embedProducts(products: CatalogProduct[]) {
  const vectors = new Map<string, Vector>();
  for (let i = 0; i < products.length; i += BATCH * PARALLEL)
    await Promise.all(
      Array.from({ length: PARALLEL }, async (_, n) => {
        const start = i + n * BATCH;
        const batch = products.slice(start, start + BATCH);
        if (!batch.length) return;
        const made = await embedTexts(batch.map(productText), 60_000);
        batch.forEach((p, k) => vectors.set(p.productId, made[k]));
      }),
    );
  return vectors;
}
