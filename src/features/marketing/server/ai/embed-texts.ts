import "server-only";

import { z } from "zod";
import type { Vector } from "../../utils/product-search";
import { postToAi } from "./ai-provider";

/** Qwen's embeddings can be cut to their first numbers. 512 keep the results and need a fifth of the space. */
const DIMENSIONS = 512;
const INSTRUCTION =
  "Given a product someone needs, find matching products in an online shop";

const reply = z.object({
  data: z.array(
    z.object({ index: z.number(), embedding: z.array(z.number()).min(1) }),
  ),
});

/** Changes when stored vectors can no longer be compared with new ones. Null when embeddings are off. */
export const embeddingVersion = () =>
  process.env.EMBEDDING_MODEL
    ? `${process.env.EMBEDDING_MODEL}/${DIMENSIONS}`
    : null;

/** A search is embedded with its task, as the model expects. A product is embedded as it is. */
export const searchText = (search: string) =>
  `Instruct: ${INSTRUCTION}\nQuery: ${search}`;

function shorten(vector: number[]): Vector {
  const short = vector.slice(0, DIMENSIONS);
  const length = Math.hypot(...short) || 1;
  return short.map((value) => value / length);
}

/** One vector per text, in the same order. Throws when the provider gives none. */
export async function embedTexts(
  texts: string[],
  timeoutMs = 8_000,
): Promise<Vector[]> {
  const post = postToAi("embeddings");
  const model = process.env.EMBEDDING_MODEL;
  if (!post || !model) throw new Error("Embeddings are not set up");
  const response = await post(
    { model, input: texts, encoding_format: "float" },
    timeoutMs,
  );
  if (!response.ok) throw new Error(`Embeddings: ${response.status}`);
  const { data } = reply.parse(await response.json());
  const vectors = new Map(data.map((row) => [row.index, row.embedding]));
  return texts.map((_, index) => {
    const vector = vectors.get(index);
    if (!vector) throw new Error("Embeddings: a vector is missing");
    return shorten(vector);
  });
}
