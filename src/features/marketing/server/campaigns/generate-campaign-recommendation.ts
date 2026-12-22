import "server-only";

import type { CatalogProduct } from "../../types/catalog-product";
import type { Candidate } from "../../utils/recommendation-candidates";
import {
  judgeChoice,
  judgeText,
  standardMessage,
  type ChosenProduct,
} from "../../utils/recommendation-checks";
import {
  buildChoiceMessages,
  buildTextMessages,
} from "../../utils/recommendation-prompts";
import { askLlm, type LlmFailure } from "../ai/ask-llm";

export type RecommendationResult =
  { ok: true; products: ChosenProduct[]; message: string } | LlmFailure;

/**
 * Products and a short text for everyone who last bought `purchased`. The provider sees the email and
 * catalog data. It never sees who bought it or how many people did. No products means nothing fits.
 */
export async function generateCampaignRecommendation(
  email: { subject: string; body: string },
  purchased: CatalogProduct,
  candidates: Candidate[],
  // Four requests at most. With the search before them they have to fit into the route's 60 seconds.
  timing: { timeoutMs?: number; retryDelayMs?: number } = { timeoutMs: 10_000 },
): Promise<RecommendationResult> {
  const choice = await askLlm(
    (problems) => buildChoiceMessages(purchased, candidates, problems),
    (answer) => judgeChoice(answer, candidates),
    // The most likely choice, not an original one.
    { temperature: 0, ...timing },
  );
  if (!choice.ok) return choice;
  const products = choice.value;
  if (!products.length) return { ok: true, products, message: "" };

  const text = await askLlm(
    (problems) => buildTextMessages(email, purchased, problems),
    (answer) => judgeText(answer, purchased, products),
    timing,
  );
  // A text that breaks a rule is replaced, so nobody approves it by accident.
  const message =
    text.ok && !text.problems.length
      ? text.value
      : standardMessage(purchased.name);
  return { ok: true, products, message };
}
