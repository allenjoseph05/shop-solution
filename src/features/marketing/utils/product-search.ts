// Hybrid product search for campaign recommendations (MAR-73): by meaning (embeddings) and by words (BM25).
// Pure and in memory, which suits thousands of products. The evaluation runs the same code.

/** How many products the AI chooses from. */
export const MAX_SHORTLIST = 40;
/** BM25's usual settings: how soon repeated words stop counting, and how much long texts are held back. */
const K1 = 1.2;
const B = 0.75;
/** Usual setting of rank fusion: with it, being high in both lists beats being first in one. */
const RANK_OFFSET = 60;

export type SearchableProduct = {
  productId: string;
  name: string;
  category: string;
  attributes: Record<string, string>;
  description?: string;
};
/** A list of numbers of length 1, so the dot product is the cosine similarity. */
export type Vector = readonly number[];

/** What is embedded and searched: "Trekking Poles. sports outdoors. Material: Aluminium. ...". */
export const productText = ({
  name,
  category,
  attributes,
  description = "",
}: SearchableProduct) =>
  [
    name,
    category.replace(/-/g, " "),
    ...Object.entries(attributes)
      .sort(([a], [b]) => (a < b ? -1 : 1))
      .map(([key, value]) => `${key}: ${value}`),
    description,
  ]
    .filter(Boolean)
    .join(". ")
    .slice(0, 800);

/** Lower-case words. A plural "s" is dropped, so "poles" finds "pole". */
export const wordsOf = (text: string) =>
  (text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []).map((word) =>
    word.length > 3 && !word.endsWith("ss") ? word.replace(/s$/, "") : word,
  );

export const dot = (a: Vector, b: Vector) =>
  a.reduce((sum, value, i) => sum + value * (b[i] ?? 0), 0);

/** BM25 for many queries on the same texts: rare words count more, long texts count less. */
export function wordIndex(texts: string[]) {
  const documents = texts.map((text) => {
    const counts = new Map<string, number>();
    const words = wordsOf(text);
    for (const word of words) counts.set(word, (counts.get(word) ?? 0) + 1);
    return { counts, length: words.length };
  });
  const total = documents.reduce((sum, { length }) => sum + length, 0);
  const average = total / documents.length || 1;
  const containing = new Map<string, number>();
  for (const { counts } of documents)
    for (const word of counts.keys())
      containing.set(word, (containing.get(word) ?? 0) + 1);

  return (query: string) => {
    const terms = [...new Set(wordsOf(query))];
    return documents.map(({ counts, length }) =>
      terms.reduce((score, term) => {
        const count = counts.get(term);
        if (!count) return score;
        const n = containing.get(term)!;
        const rarity = Math.log(1 + (documents.length - n + 0.5) / (n + 0.5));
        const held = K1 * (1 - B + (B * length) / average);
        return score + (rarity * count * (K1 + 1)) / (count + held);
      }, 0),
    );
  };
}

/** The items by score, the best first. */
export const ranked = <T>(items: T[], scores: number[]) =>
  items
    .map((item, i) => ({ item, score: scores[i] }))
    .sort((a, b) => b.score - a.score)
    .map(({ item }) => item);

/**
 * Hybrid score by reciprocal rank fusion. It adds up places instead of scores, because the scores of the
 * two searches cannot be compared. A product that only one search finds (score above 0) still counts.
 */
export function fuseRanks(...searches: number[][]) {
  const total = (searches[0] ?? []).map(() => 0);
  for (const scores of searches)
    ranked([...scores.keys()], scores)
      .filter((i) => scores[i] > 0)
      .forEach((i, place) => (total[i] += 1 / (RANK_OFFSET + place + 1)));
  return total;
}

/** The best of every list, then the second best of every list and so on, each item once. */
export function takeInTurn<T>(lists: T[][], limit: number) {
  const taken = new Set<T>();
  const longest = Math.max(0, ...lists.map((list) => list.length));
  for (let i = 0; i < longest; i++)
    for (const list of lists)
      if (taken.size < limit && i < list.length) taken.add(list[i]);
  return [...taken];
}

/**
 * The best products for each search in turn, so that every need gets a place in the shortlist. A product
 * without a vector can still be found by its words.
 */
export function searchProducts<T extends SearchableProduct>(
  products: T[],
  vectors: ReadonlyMap<string, Vector>,
  searches: { text: string; vector: Vector }[],
  limit = MAX_SHORTLIST,
): T[] {
  const byWords = wordIndex(products.map(productText));
  const lists = searches.map(({ text, vector }) => {
    const meaning = products.map(({ productId }) => {
      const product = vectors.get(productId);
      return product ? dot(vector, product) : 0;
    });
    return ranked(products, fuseRanks(meaning, byWords(text)));
  });
  return takeInTurn(lists, limit);
}
