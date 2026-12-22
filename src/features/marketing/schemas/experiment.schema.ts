import { z } from "zod";

// Mirrors the experiment schemas in src/features/marketing/api/openapi.yaml.

const text = (max: number) =>
  z
    .string({ error: "Enter a text." })
    .trim()
    .min(1, "Enter a text.")
    .max(max, `Use at most ${max} characters.`);

export const CREATIVE_TONES = [
  "friendly",
  "premium",
  "playful",
  "factual",
] as const;

const offerId = z
  .string({ error: "Choose a product." })
  .trim()
  .min(1, "Choose a product.")
  .max(128, "Choose a product.");
const promotionId = z.string().trim().min(1).max(128).optional();
// The objective goes to the AI provider, so contact details are refused.
const objective = text(200).refine(
  (value) => !/\S@\S|\+?\d[\d\s()/-]{7,}\d/.test(value),
  "Remove email addresses and phone numbers.",
);
const tone = z.enum(CREATIVE_TONES, { error: "Choose a tone." });
const evidence = z.array(z.string().min(1).max(10)).min(1).max(30);

/** POST /experiments/ai-draft */
export const experimentDraftSchema = z
  .object({ offerId, promotionId, objective, tone })
  .strict();

/** GET /experiments/offers */
export const experimentOfferQuerySchema = z
  .object({ q: z.string().trim().max(100).default("") })
  .strict();

/** The approved AI draft behind the two texts. Omitted for texts written by hand. */
const creativeSchema = z
  .object({
    offerId,
    promotionId,
    objective,
    tone,
    hypothesis: text(400),
    factsVersion: z.string().min(1).max(64),
    evidenceA: evidence,
    evidenceB: evidence,
  })
  .strict();

export const experimentCreateSchema = z
  .object({
    name: text(100),
    variantA: text(300),
    variantB: text(300),
    percentA: z
      .number({ error: "Enter a whole number." })
      .int("Enter a whole number.")
      .min(1, "Enter 1 to 99.")
      .max(99, "Enter 1 to 99.")
      .default(50),
    creative: creativeSchema.optional(),
  })
  .strict();

export const experimentIdSchema = z.string().trim().min(1).max(64);

/** A random ID the page creates for a browser. It carries no personal data. */
export const visitorSchema = z
  .object({
    visitorId: z
      .string({ error: "Send a visitorId." })
      .regex(/^[A-Za-z0-9-]{8,64}$/, "Use 8 to 64 letters, digits or -."),
  })
  .strict();

export type CreateExperimentInput = z.output<typeof experimentCreateSchema>;
export type ExperimentDraftInput = z.output<typeof experimentDraftSchema>;
