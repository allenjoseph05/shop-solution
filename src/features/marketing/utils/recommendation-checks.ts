import { z } from "zod";
import type { CatalogProduct } from "../types/catalog-product";
import {
  MAX_RECOMMENDATIONS,
  RECOMMENDATION_TEXT_MAX,
  type RecommendedProduct,
} from "./campaign-personalisation";
import { checkClaims } from "./claim-checks";
import type { Candidate } from "./recommendation-candidates";
import { factsOf, MAX_SEARCHES, MIN_SEARCHES } from "./recommendation-prompts";

// Checks the AI's answers for campaign recommendations (MAR-72, MAR-73) before a manager sees them.

/** The lowest rating that is shown: "clearly used or worn together with it". */
const MIN_FIT = 4;

const ratedSchema = z.object({
  id: z.coerce.string(),
  name: z.string(),
  fit: z.coerce.number(),
  reason: z.string().trim().catch(""),
});
const choiceSchema = z.object({
  // One malformed entry does not spoil the others.
  recommendations: z
    .array(z.unknown())
    .transform((items) =>
      items.flatMap((item) => ratedSchema.safeParse(item).data ?? []),
    ),
});
const textSchema = z.object({ message: z.string().trim().min(1) });

const WRONG_FORMAT = {
  value: null,
  problems: ["The answer did not match the JSON format."],
};

const searchesSchema = z.object({ searches: z.array(z.unknown()) });

const SEARCH_MAX = 60;

/** Different, short searches. Too few cannot fill a shortlist. */
export function judgeSearches(answer: unknown) {
  const parsed = searchesSchema.safeParse(answer);
  if (!parsed.success) return WRONG_FORMAT;
  const texts = parsed.data.searches
    .filter((search) => typeof search === "string")
    .map((search) => search.trim().toLowerCase())
    .filter((search) => search && search.length <= SEARCH_MAX);
  const value = [...new Set(texts)].slice(0, MAX_SEARCHES);
  return value.length < MIN_SEARCHES
    ? { value: null, problems: [`Write at least ${MIN_SEARCHES} searches.`] }
    : { value, problems: [] };
}

export type ChosenProduct = RecommendedProduct & { reason: string };

const GREETING =
  /^(?:hi|hey|hello|dear|good (?:morning|day|evening)|hallo|liebe[rs]?|guten (?:tag|morgen|abend))\b/i;
const WHEN_BOUGHT =
  /\b(?:your (?:brand[- ])?new|(?:just|recently) (?:bought|purchased|ordered)|(?:recent|latest|last) (?:purchase|order)|(?:dein|ihr|euer)\w* neue\w*)\b/i;

const ABOUT_THE_READER =
  /\b(?:little ones?|your (?:child(?:ren)?|kids?|son|daughter|baby|wife|husband|family|age))\b/i;

const COMMON_WORDS = new Set(["and", "for", "the", "set", "pair", "with"]);
const contentWords = (text: string) =>
  new Set(
    (text.toLowerCase().match(/\p{L}{3,}/gu) ?? []).filter(
      (word) => !COMMON_WORDS.has(word),
    ),
  );

/** What is wrong with a text, as far as rules can tell. */
function checkText(
  message: string,
  purchased: CatalogProduct,
  chosen: { name: string }[],
) {
  const said = contentWords(message);
  const own = contentWords(purchased.name);
  const mentioned = [
    ...contentWords(chosen.map(({ name }) => name).join(" ")),
  ].filter((word) => said.has(word) && !own.has(word));
  return [
    ...checkClaims(message, factsOf(purchased)),
    ...(message.length > RECOMMENDATION_TEXT_MAX
      ? ["The message is too long."]
      : []),
    ...(GREETING.test(message) ? ["Remove the greeting."] : []),
    ...(WHEN_BOUGHT.test(message)
      ? ["Do not say when the product was bought or that it is new."]
      : []),
    ...(ABOUT_THE_READER.test(message)
      ? ["Do not assume anything about the customer or their family."]
      : []),
    ...(mentioned.length
      ? [`Do not mention listed products: ${mentioned.join(", ")}.`]
      : []),
  ];
}

/** Models often copy a whole line of the list, "Leather Belt | Material: Leather". */
const plainName = (name: string) => name.split(" | ")[0].trim().toLowerCase();

/** The products from our list that the model itself rates as a good fit, the best first. */
export function judgeChoice(answer: unknown, candidates: Candidate[]) {
  const parsed = choiceSchema.safeParse(answer);
  if (!parsed.success) return WRONG_FORMAT;
  // Models mix up ids in long lists, but the repeated name tells which product the reason is about.
  const find = (id: string, name: string) => {
    const named = candidates.filter(
      ({ product }) => plainName(product.name) === plainName(name),
    );
    return (named.find((candidate) => candidate.id === id) ?? named[0])
      ?.product;
  };
  const chosen = new Map<string, ChosenProduct>();
  const unknown: string[] = [];
  const bestFirst = parsed.data.recommendations.sort((a, b) => b.fit - a.fit);
  for (const { id, name, fit, reason } of bestFirst) {
    const product = find(id, name);
    if (!product) unknown.push(name);
    else if (fit >= MIN_FIT)
      chosen.set(product.productId, {
        productId: product.productId,
        name: product.name,
        reason,
      });
  }
  const value = [...chosen.values()].slice(0, MAX_RECOMMENDATIONS);
  return {
    value,
    // With good products in hand, one invented name is no reason to ask again.
    problems: value.length
      ? []
      : [
          ...unknown.map((name) => `"${name}" is not in "products".`),
          `No product has a fit of ${MIN_FIT} or 5. Go through every category again.`,
        ],
  };
}

export function judgeText(
  answer: unknown,
  purchased: CatalogProduct,
  chosen: { name: string }[],
) {
  const parsed = textSchema.safeParse(answer);
  if (!parsed.success) return WRONG_FORMAT;
  const { message } = parsed.data;
  return { value: message, problems: checkText(message, purchased, chosen) };
}

/** True for every product, so it can replace a text that breaks a rule. */
export const standardMessage = (purchasedName: string) =>
  `Goes well with your ${purchasedName}:`.slice(0, RECOMMENDATION_TEXT_MAX);
