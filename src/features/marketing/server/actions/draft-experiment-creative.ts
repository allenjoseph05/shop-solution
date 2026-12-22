import "server-only";

import {
  experimentDraftSchema,
  type ExperimentDraftInput,
} from "../../schemas/experiment.schema";
import {
  buildFacts,
  factsVersion,
  PROMPT_VERSION,
} from "../../utils/experiment-creative";
import { fail, invalidInput, ok, readJsonBody } from "../../utils/http";
import {
  loadExperimentOffer,
  relatedProductNames,
  toOfferDto,
} from "../experiment-offers";
import { generateExperimentCreative } from "../generate-experiment-creative";
import { asManager } from "./api-handlers";

export const OFFER_ERRORS = {
  offer_not_found: () =>
    fail(404, "offer_not_found", "This product is not on sale any more."),
  promotion_not_eligible: () =>
    fail(
      409,
      "promotion_not_eligible",
      "This promotion has ended or does not apply to the product.",
    ),
};

/** The product, its live promotion and the numbered facts a message may use. */
export async function loadCreativeFacts(input: {
  offerId: string;
  promotionId?: string;
}) {
  const found = await loadExperimentOffer(input.offerId, input.promotionId);
  if (!found.ok) return found;
  const facts = buildFacts(
    found.offer,
    found.promotion?.name ?? null,
    await relatedProductNames(found.offer.productId),
  );
  return { ...found, facts, factsVersion: factsVersion(facts) };
}

export async function draftExperimentCreative(input: ExperimentDraftInput) {
  const source = await loadCreativeFacts(input);
  if (!source.ok) return source;
  const result = await generateExperimentCreative(input, source.facts);
  if (!result.ok) return { ok: false, reason: "ai_unavailable" } as const;
  const { draft, issues } = result;
  const variant = ({ text, angle, factIds }: typeof draft.variantA) => ({
    text,
    angle,
    evidence: factIds,
  });
  return {
    ok: true,
    data: {
      offer: toOfferDto(source.offer),
      promotion: source.promotion,
      facts: source.facts,
      factsVersion: source.factsVersion,
      promptVersion: PROMPT_VERSION,
      variantA: variant(draft.variantA),
      variantB: variant(draft.variantB),
      hypothesis: draft.hypothesis,
      issues,
    },
  } as const;
}

// POST /experiments/ai-draft (a suggestion only; nothing is saved)
export function draftExperimentCreativeHandler(request: Request) {
  return asManager(request, "promotions:write", async () => {
    const input = experimentDraftSchema.safeParse(await readJsonBody(request));
    if (!input.success) return invalidInput(input.error);
    let result;
    try {
      result = await draftExperimentCreative(input.data);
    } catch (error) {
      console.error("[marketing] draftExperimentCreative failed", error);
      return fail(
        503,
        "catalog_unavailable",
        "The product catalog is not available right now.",
      );
    }
    if (result.ok) return ok(result.data);
    return result.reason === "ai_unavailable"
      ? fail(
          503,
          "ai_unavailable",
          "No AI draft is available right now. You can write both texts yourself below.",
        )
      : OFFER_ERRORS[result.reason]();
  });
}
