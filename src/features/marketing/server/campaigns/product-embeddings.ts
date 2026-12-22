import "server-only";

import { createHash } from "node:crypto";
import { db } from "@/server/db";
import type { CatalogProduct } from "../../types/catalog-product";
import { productText, type Vector } from "../../utils/product-search";
import { embeddingVersion, embedTexts } from "../ai/embed-texts";
import { optional } from "../optional";

const BATCH = 100;
/** A big catalog is embedded over several drafts. Until then its other products are found by their words. */
const BATCHES_PER_DRAFT = 4;

/**
 * The stored vectors of these products. New products and those whose text changed are embedded first, so
 * there is no separate job to run and no vector gets old.
 */
export async function loadProductVectors(products: CatalogProduct[]) {
  const model = embeddingVersion();
  const vectors = new Map<string, Vector>();
  if (!model) return vectors;

  const wanted = new Map(
    products.map((product) => {
      const text = productText(product);
      const textHash = createHash("sha256").update(text).digest("hex");
      return [product.productId, { text, textHash }];
    }),
  );
  const stored = await db.marketingProductEmbedding.findMany({
    where: { model },
    select: { productId: true, textHash: true, vector: true },
  });
  for (const { productId, textHash, vector } of stored)
    if (wanted.get(productId)?.textHash === textHash)
      vectors.set(productId, vector);

  const missing = [...wanted].filter(([productId]) => !vectors.has(productId));
  await Promise.all(
    Array.from({ length: BATCHES_PER_DRAFT }, async (_, i) => {
      const batch = missing.slice(i * BATCH, (i + 1) * BATCH);
      if (!batch.length) return;
      const made = await optional("Embedding products", () =>
        embedTexts(batch.map(([, { text }]) => text)),
      );
      if (!made) return;
      const rows = batch.map(([productId, { textHash }], index) => ({
        productId,
        model,
        textHash,
        vector: [...made[index]],
      }));
      for (const { productId, vector } of rows) vectors.set(productId, vector);
      await db.$transaction([
        db.marketingProductEmbedding.deleteMany({
          where: { productId: { in: rows.map((row) => row.productId) } },
        }),
        // Two managers may do this at the same moment.
        db.marketingProductEmbedding.createMany({
          data: rows,
          skipDuplicates: true,
        }),
      ]);
    }),
  );
  return vectors;
}
