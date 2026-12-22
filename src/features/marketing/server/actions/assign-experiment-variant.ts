import "server-only";

import { checkPublicRateLimit } from "./check-public-rate-limit";

import { db } from "@/server/db";
import {
  experimentIdSchema,
  visitorSchema,
} from "../../schemas/experiment.schema";
import { assignVariant } from "../../utils/assign-variant";
import { fail, invalidInput, ok } from "../../utils/http";
import { loadExperimentOffer, toOfferDto } from "../experiment-offers";

/**
 * The visitor's variant. The first call records that they saw it. With a linked product it also returns
 * the live product and promotion, and "unavailable" once either is gone, so no old offer is shown.
 */
export async function assignExperimentVariant(
  experimentId: string,
  visitorId: string,
) {
  const experiment = await db.marketingExperiment.findUnique({
    where: { id: experimentId },
  });
  if (!experiment) return null;
  const linked = experiment.offerId
    ? await loadExperimentOffer(experiment.offerId, experiment.promotionId)
    : null;
  if (linked && !linked.ok) return "unavailable";
  const { variant } = await db.marketingExperimentVisitor.upsert({
    where: { experimentId_visitorId: { experimentId, visitorId } },
    create: {
      experimentId,
      visitorId,
      variant: assignVariant(experimentId, visitorId, experiment.percentA),
    },
    update: {},
  });
  return {
    experimentId,
    variant,
    text: variant === "A" ? experiment.variantA : experiment.variantB,
    ...(linked && {
      product: toOfferDto(linked.offer),
      promotion: linked.promotion,
    }),
  };
}

// GET /experiments/{id}/assignment?visitorId= (public: a shop page asks for its visitor)
export async function assignExperimentVariantHandler(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const limited = await checkPublicRateLimit(request, "assignment");
  if (limited) return limited;
  const id = experimentIdSchema.safeParse((await context.params).id);
  const input = visitorSchema.safeParse(
    Object.fromEntries(new URL(request.url).searchParams),
  );
  if (!input.success) return invalidInput(input.error);
  let assignment;
  try {
    assignment =
      id.success &&
      (await assignExperimentVariant(id.data, input.data.visitorId));
  } catch (error) {
    console.error("[marketing] assignExperimentVariant failed", error);
    return fail(503, "unavailable", "Try again in a moment.");
  }
  if (assignment === "unavailable")
    return fail(
      409,
      "experiment_unavailable",
      "This product or promotion is not available any more.",
    );
  return assignment
    ? ok(assignment)
    : fail(404, "experiment_not_found", "Experiment not found.");
}
