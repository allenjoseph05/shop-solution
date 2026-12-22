import "server-only";

import { db } from "@/server/db";
import {
  experimentCreateSchema,
  type CreateExperimentInput,
} from "../../schemas/experiment.schema";
import {
  checkCreative,
  completeEvidence,
  PROMPT_VERSION,
} from "../../utils/experiment-creative";
import { fail, invalidInput, ok, readJsonBody } from "../../utils/http";
import { asManager } from "./api-handlers";
import { loadCreativeFacts, OFFER_ERRORS } from "./draft-experiment-creative";

type Creative = NonNullable<CreateExperimentInput["creative"]>;

/** Saves the experiment. `creative` holds the reviewed source of AI-assisted texts. */
export function createExperiment(
  { creative, ...input }: CreateExperimentInput,
  source?: Awaited<ReturnType<typeof approveCreative>> & { ok: true },
) {
  return db.marketingExperiment.create({
    data:
      creative && source
        ? {
            ...input,
            offerId: creative.offerId,
            promotionId: creative.promotionId,
            hypothesis: creative.hypothesis,
            creative: source.provenance,
          }
        : input,
  });
}

/** Checks the edited texts again, against facts read now. The browser's version is never trusted. */
async function approveCreative(
  creative: Creative,
  variantA: string,
  variantB: string,
) {
  const source = await loadCreativeFacts(creative);
  if (!source.ok)
    return { ok: false, response: OFFER_ERRORS[source.reason]() } as const;
  const { facts } = source;
  const known = new Set(facts.map((fact) => fact.id));
  if (
    source.factsVersion !== creative.factsVersion ||
    ![...creative.evidenceA, ...creative.evidenceB].every((id) => known.has(id))
  )
    return {
      ok: false,
      response: fail(
        409,
        "facts_changed",
        "The product details changed since this draft. Generate it again.",
      ),
    } as const;
  const issues = checkCreative(variantA, variantB, facts);
  if (issues.length) {
    const fieldErrors: Record<string, string[]> = {};
    for (const { field, message } of issues)
      (fieldErrors[field] ??= []).push(message);
    return {
      ok: false,
      response: fail(
        422,
        "creative_rejected",
        "Correct the messages before you create the experiment.",
        fieldErrors,
      ),
    } as const;
  }
  return {
    ok: true,
    provenance: {
      promptVersion: PROMPT_VERSION,
      model: process.env.LLM_MODEL ?? null,
      objective: creative.objective,
      tone: creative.tone,
      factsVersion: source.factsVersion,
      facts,
      evidenceA: completeEvidence(variantA, creative.evidenceA, facts),
      evidenceB: completeEvidence(variantB, creative.evidenceB, facts),
    },
  } as const;
}

// POST /experiments
export function createExperimentHandler(request: Request) {
  return asManager(request, "promotions:write", async () => {
    const input = experimentCreateSchema.safeParse(await readJsonBody(request));
    if (!input.success) return invalidInput(input.error);
    const { creative, variantA, variantB } = input.data;
    if (!creative) return ok(await createExperiment(input.data), 201);
    let source;
    try {
      source = await approveCreative(creative, variantA, variantB);
    } catch (error) {
      console.error("[marketing] approveCreative failed", error);
      return fail(
        503,
        "catalog_unavailable",
        "The product catalog is not available right now.",
      );
    }
    return source.ok
      ? ok(await createExperiment(input.data, source), 201)
      : source.response;
  });
}
