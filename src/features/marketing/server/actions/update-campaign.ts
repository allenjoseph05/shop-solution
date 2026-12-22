import "server-only";

import { db } from "@/server/db";
import {
  campaignIdSchema,
  campaignInputSchema,
  type CampaignInput,
} from "../../schemas/campaign.schema";
import { invalidInput, ok, readJsonBody } from "../../utils/http";
import { findUnknownProducts } from "../campaigns/campaign-products";
import { asManager } from "./api-handlers";
import {
  unknownProducts,
  notEditable,
  type IdContext,
} from "./campaign-responses";
import { getCampaign } from "./get-campaign";

/** Only drafts change: a scheduled or sent email stays as it was approved. */
export async function updateCampaign(
  id: string,
  { name, recommendations, ...email }: CampaignInput,
) {
  const changed = await db.$transaction(async (tx) => {
    const { count } = await tx.marketingCampaign.updateMany({
      where: { campaignId: id, status: "draft" },
      data: email,
    });
    if (!count) return false;
    await tx.campaign.update({ where: { id }, data: { name } });
    if (recommendations) {
      const table = tx.marketingCampaignRecommendation;
      await table.deleteMany({ where: { campaignId: id } });
      await table.createMany({
        data: recommendations.map((group) => ({ campaignId: id, ...group })),
      });
    }
    return true;
  });
  return changed ? getCampaign(id) : null;
}

// PATCH /campaigns/{id}
export function updateCampaignHandler(request: Request, context: IdContext) {
  return asManager(request, "promotions:write", async () => {
    const id = campaignIdSchema.safeParse((await context.params).id);
    const input = campaignInputSchema.safeParse(await readJsonBody(request));
    if (!input.success) return invalidInput(input.error);
    const unknown = await findUnknownProducts(input.data.recommendations);
    if (unknown.length) return unknownProducts(unknown);
    const campaign = id.success && (await updateCampaign(id.data, input.data));
    return campaign ? ok(campaign) : notEditable();
  });
}
