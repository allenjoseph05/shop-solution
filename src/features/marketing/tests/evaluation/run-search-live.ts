import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { askLlm } from "../../server/ai/ask-llm";
import {
  embeddingVersion,
  embedTexts,
  searchText,
} from "../../server/ai/embed-texts";
import type { CatalogProduct } from "../../types/catalog-product";
import {
  dot,
  fuseRanks,
  MAX_SHORTLIST,
  productText,
  ranked,
  takeInTurn,
  wordIndex,
} from "../../utils/product-search";
import {
  MAX_CANDIDATES,
  selectCandidates,
} from "../../utils/recommendation-candidates";
import { judgeSearches } from "../../utils/recommendation-checks";
import { buildSearchMessages } from "../../utils/recommendation-prompts";
import { embedProducts } from "./embed-products";
import { BIG_CATALOG, OTHER_PRODUCTS } from "./other-products";
import {
  CATALOG,
  CHECK_CASES,
  RECOMMENDATION_CASES,
} from "./recommendation-cases";
import { similarProducts } from "./similar-products";

// Compares ways to build the shortlist for the AI (MAR-73) and writes the report. From the repo root:
//   node --env-file=.env --conditions=react-server --import tsx src/features/marketing/tests/evaluation/run-search-live.ts
// An optional file name keeps the AI's searches, so a second run asks the chat model nothing.

const REPORT = "src/features/marketing/docs/product-search-evaluation.md";
const START_EVERY_MS = 1_100;
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const cases = Object.entries({ ...RECOMMENDATION_CASES, ...CHECK_CASES })
  // The same purchase twice would count twice.
  .filter(
    ([, { purchased }], i, all) =>
      all.findIndex(([, other]) => other.purchased === purchased) === i,
  )
  .map(([name, item]) => ({
    name,
    source: CATALOG.find((p) => p.name === item.purchased)!,
    expected: [...item.best, ...item.fits],
  }));

const file = process.argv[2];
const searches: Record<string, string[]> =
  file && existsSync(file)
    ? JSON.parse(readFileSync(file, "utf8"))
    : Object.fromEntries(
        await Promise.all(
          cases.map(async ({ name, source }, i) => {
            await sleep(i * START_EVERY_MS);
            const answer = await askLlm(
              (problems) => buildSearchMessages(source, problems),
              judgeSearches,
              { temperature: 0 },
            );
            if (!answer.ok) console.warn(name, answer.reason);
            return [name, answer.ok ? answer.value : []];
          }),
        ),
      );
if (file) writeFileSync(file, JSON.stringify(searches, null, 2));

const start = performance.now();
const productVectors = await embedProducts(BIG_CATALOG);
const embedMs = performance.now() - start;
const allSearches = [...new Set(Object.values(searches).flat())];
const searchVectors = await embedTexts(allSearches.map(searchText), 60_000);
const vectorOf = new Map(allSearches.map((s, i) => [s, searchVectors[i]]));

/** Weighted sum of both scores, each from 0 to 1. The weight is a guess and was not tuned. */
const MEANING_WEIGHT = 0.7;
function weightedSum(meaning: number[], words: number[]) {
  const [a, b] = [meaning, words].map((scores) => {
    const low = Math.min(...scores);
    const range = Math.max(...scores) - low || 1;
    return scores.map((score) => (score - low) / range);
  });
  return a.map(
    (score, i) => MEANING_WEIGHT * score + (1 - MEANING_WEIGHT) * b[i],
  );
}

type Score = (meaning: number[], words: number[]) => number[];
const WAYS: Record<string, Score | null> = {
  "Rules (MAR-72)": null,
  "Words only (BM25)": (_, words) => words,
  "Meaning only (embeddings)": (meaning) => meaning,
  "Hybrid, weighted sum": weightedSum,
  "Hybrid, rank fusion (used)": fuseRanks,
};

/** Share of the fitting products that reach the shortlist. */
function measure(
  catalog: CatalogProduct[],
  score: Score | null,
  limit: number,
) {
  const byWords = wordIndex(catalog.map(productText));
  const found = cases.map(({ name, source, expected }) => {
    let list: CatalogProduct[];
    if (score) {
      const products = catalog.filter((p) => p !== source);
      const keep = catalog.map((p) => p !== source);
      const lists = searches[name].map((search) => {
        const vector = vectorOf.get(search)!;
        const meaning = catalog.map((p) =>
          dot(vector, productVectors.get(p.productId)!),
        );
        return ranked(
          products,
          score(meaning, byWords(search)).filter((_, i) => keep[i]),
        );
      });
      list = takeInTurn(lists, limit);
    } else
      list = selectCandidates(source.productId, catalog, {
        boughtTogether: [],
        similar: similarProducts(source, catalog).slice(0, 10),
      })
        .slice(0, limit)
        .map(({ product }) => product);
    const names = new Set(list.map((p) => p.name));
    return (
      expected.filter((product) => names.has(product)).length / expected.length
    );
  });
  return found.reduce((sum, share) => sum + share, 0) / found.length;
}

const LIMITS = [10, 20, MAX_SHORTLIST, MAX_CANDIDATES];
const percent = (share: number) => `${Math.round(share * 100)} %`;
const table = (catalog: CatalogProduct[]) =>
  [
    `| Shortlist built by | ${LIMITS.map((n) => `Best ${n}`).join(" | ")} |`,
    `| --- |${LIMITS.map(() => " --- |").join("")}`,
    ...Object.entries(WAYS).map(
      ([way, score]) =>
        `| ${way} | ${LIMITS.map((n) => percent(measure(catalog, score, n))).join(" | ")} |`,
    ),
  ].join("\n");

const report = `## ${CATALOG.length} products (Marketplace's sample catalog)

${table(CATALOG)}

## ${BIG_CATALOG.length} products (with ${OTHER_PRODUCTS.length} made-up ones that fit no purchase)

${table(BIG_CATALOG)}`;
console.log(
  report,
  `\n${BIG_CATALOG.length} products embedded in ${Math.round(embedMs)} ms`,
);
writeFileSync(
  REPORT,
  `# Product search for campaign recommendations: live evaluation

Written by \`tests/evaluation/run-search-live.ts\` on ${new Date().toISOString().slice(0, 10)}. For ${cases.length} purchases, the numbers show how many of
the fitting products reach the shortlist from which the AI chooses. A product that is not on it can never be recommended.
The fitting products were written down for MAR-72, before this search existed ([cases](recommendation-cases-link)).
No customer data.

- Embeddings: \`${embeddingVersion()}\`, all ${BIG_CATALOG.length} products in ${(embedMs / 1000).toFixed(1)} s, once
- Searches: written by \`${process.env.LLM_MODEL}\`

${report}

The made-up products are clearly different from the fitting ones. A real big catalog also has many good alternatives, so
these numbers show that the search copes with size, not how good it would be in a real shop.

The rules send ${MAX_CANDIDATES} products to the AI and the search ${MAX_SHORTLIST}, so compare "Best ${MAX_CANDIDATES}" of the rules with "Best ${MAX_SHORTLIST}" of the search. In a
shop with up to ${MAX_CANDIDATES} products the rules miss nothing. Embeddings alone do as well as both hybrids here; differences of a few
points mean nothing with ${cases.length} purchases. We keep the hybrid because it also finds products that have no embedding yet, and
rank fusion because it needs no weight.

## What the AI searched for

${cases.map(({ name, source }) => `- **${source.name}:** ${searches[name].join(", ") || "-"}`).join("\n")}
`.replace(
    "recommendation-cases-link",
    "../tests/evaluation/recommendation-cases.ts",
  ),
);
