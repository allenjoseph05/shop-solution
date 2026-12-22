import { z } from "zod";
import {
  MAX_RECOMMENDATIONS,
  RECOMMENDATION_TEXT_MAX,
} from "../utils/campaign-personalisation";

const text = (max: number) =>
  z
    .string({ error: "Enter a text." })
    .trim()
    .min(1, "Enter a text.")
    .max(max, `Use at most ${max} characters.`);

/** A manager reads every group before sending, so there cannot be endless ones. */
export const MAX_RECOMMENDATION_GROUPS = 10;

const productId = z.string().trim().min(1).max(64);
const allDifferent = (values: string[]) =>
  new Set(values).size === values.length;

/** What customers who last bought `sourceProductId` get, as approved by the manager. */
export const campaignRecommendationSchema = z
  .object({
    sourceProductId: productId,
    message: text(RECOMMENDATION_TEXT_MAX),
    productIds: z
      .array(productId)
      .min(1, "Choose at least one product.")
      .max(MAX_RECOMMENDATIONS, `Choose at most ${MAX_RECOMMENDATIONS}.`)
      .refine(allDifferent, "Choose each product once."),
  })
  .strict()
  .refine((value) => !value.productIds.includes(value.sourceProductId), {
    path: ["productIds"],
    message: "Do not recommend the product they already have.",
  });

export const campaignInputSchema = z
  .object({
    name: text(200),
    subject: text(300),
    body: text(5000),
    // Left out: off for a new campaign, unchanged for an existing one.
    greetByName: z.boolean().optional(),
    suggestProducts: z.boolean().optional(),
    /** Used only with suggestProducts. An empty list removes them all. */
    recommendations: z
      .array(campaignRecommendationSchema)
      .max(MAX_RECOMMENDATION_GROUPS)
      .refine(
        (groups) => allDifferent(groups.map((group) => group.sourceProductId)),
        "Use one recommendation per purchased product.",
      )
      .optional(),
  })
  .strict();

export const campaignScheduleSchema = z
  .object({
    scheduledAt: z.iso
      .datetime({ offset: true, error: "Enter a date and time." })
      .refine((v) => new Date(v) > new Date(), "Choose a future time."),
  })
  .strict();

export const campaignIdSchema = z.string().trim().min(1).max(64);

export const campaignDraftSchema = z.object({ brief: text(2000) }).strict();

export const campaignRecommendationDraftSchema = z
  .object({
    sourceProductId: productId,
    subject: text(300),
    body: text(5000),
  })
  .strict();

export type CampaignRecommendationDraftInput = z.output<
  typeof campaignRecommendationDraftSchema
>;
export type CampaignInput = z.output<typeof campaignInputSchema>;
