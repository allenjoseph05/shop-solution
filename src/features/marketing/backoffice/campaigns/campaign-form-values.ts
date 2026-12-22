import type { PersonalOptions } from "../../utils/campaign-personalisation";
import { campaignInputSchema } from "./campaign.schema";
import type { CampaignBody, Recommendation } from "./campaign-client";
import { campaignTexts } from "./campaign-texts";

// Form state of the campaign editor (MAR-24). Fields exactly as MAR-22's CampaignInput: name,
// subject, body. No segment (MAR-38) and no schedule (MAR-26).

export const fieldNames = ["name", "subject", "body"] as const;
export type FieldName = (typeof fieldNames)[number];
export type CampaignFormValues = Record<FieldName, string> &
  PersonalOptions & { recommendations: Recommendation[] };
export type FieldErrors = Partial<
  Record<FieldName | "recommendations", string>
>;

export const emptyValues: CampaignFormValues = {
  name: "",
  subject: "",
  body: "",
  greetByName: false,
  suggestProducts: false,
  recommendations: [],
};

const t = campaignTexts.field;

/** Our texts for the rules of campaignInputSchema (campaign.schema.ts, MAR-22). */
export function validateCampaignForm(values: CampaignFormValues): FieldErrors {
  const errors: FieldErrors = {};
  const name = values.name.trim();
  const subject = values.subject.trim();
  if (!name) errors.name = t.nameRequired;
  else if (name.length > 200) errors.name = t.nameLong;
  if (!subject) errors.subject = t.subjectRequired;
  else if (subject.length > 300) errors.subject = t.subjectLong;
  if (!values.body.trim()) errors.body = t.bodyRequired;
  const unfinished = values.suggestProducts
    ? values.recommendations.filter(
        ({ message, products }) => !message.trim() || !products.length,
      )
    : [];
  if (unfinished.length)
    errors.recommendations = t.recommendationsUnfinished(
      unfinished.map(({ sourceName }) => sourceName),
    );
  // Safety net: the shared schema must agree, so the server never rejects what we accept.
  if (
    Object.keys(errors).length === 0 &&
    !campaignInputSchema.safeParse(toCampaignBody(values)).success
  ) {
    errors.body = campaignTexts.checkFields;
  }
  return errors;
}

export function firstErrorField(errors: FieldErrors) {
  return ([...fieldNames, "recommendations"] as const).find(
    (field) => errors[field],
  );
}

/** API fieldErrors → one text per field: ours when we know the rule, else the API's message. */
export function mapApiFieldErrors(
  fieldErrors: Record<string, string[]>,
  values: CampaignFormValues,
): FieldErrors {
  const ours = validateCampaignForm(values);
  const mapped: FieldErrors = {};
  for (const field of fieldNames) {
    const messages = fieldErrors[field];
    if (messages?.length) mapped[field] = ours[field] ?? messages[0];
  }
  // The API names the exact place, such as "recommendations.0.message".
  const recommendations = Object.entries(fieldErrors).find(([path]) =>
    path.startsWith("recommendations"),
  );
  if (recommendations) mapped.recommendations = recommendations[1][0];
  return mapped;
}

/** Exactly CampaignInput. PATCH requires the three texts, so edits send everything. */
export function toCampaignBody(values: CampaignFormValues): CampaignBody {
  return {
    name: values.name.trim(),
    subject: values.subject.trim(),
    body: values.body.trim(),
    greetByName: values.greetByName,
    suggestProducts: values.suggestProducts,
    recommendations: values.suggestProducts
      ? values.recommendations.map(
          ({ sourceProductId, message, products }) => ({
            sourceProductId,
            message: message.trim(),
            productIds: products.map((product) => product.productId),
          }),
        )
      : [],
  };
}

export function isUnchanged(
  values: CampaignFormValues,
  saved: CampaignFormValues,
) {
  return (
    JSON.stringify(toCampaignBody(values)) ===
    JSON.stringify(toCampaignBody(saved))
  );
}
