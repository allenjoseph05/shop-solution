import "server-only";

import { db } from "@/server/db";
import {
  campaignInputSchema,
  type CampaignInput,
} from "../../schemas/campaign.schema";
import { invalidInput, ok, readJsonBody } from "../../utils/http";
import { findUnknownProducts } from "../campaigns/campaign-products";
import { asManager } from "./api-handlers";
import { unknownProducts } from "./campaign-responses";
import { getCampaign } from "./get-campaign";

export async function createCampaign({
  name,
  recommendations = [],
  ...email
}: CampaignInput) {
  const { campaignId } = await db.marketingCampaign.create({
    data: {
      ...email,
      recommendations: { create: recommendations },
      campaign: { create: { name, startsAt: new Date() } },
    },
    select: { campaignId: true },
  });
  return getCampaign(campaignId);
}

// POST /campaigns
export function createCampaignHandler(request: Request) {
  return asManager(request, "promotions:write", async () => {
    const input = campaignInputSchema.safeParse(await readJsonBody(request));
    if (!input.success) return invalidInput(input.error);
    const unknown = await findUnknownProducts(input.data.recommendations);
    if (unknown.length) return unknownProducts(unknown);
    return ok(await createCampaign(input.data), 201);
  });
}
