import "server-only";

import { db } from "@/server/db";
import { campaignIdSchema } from "../../schemas/campaign.schema";
import { toCampaignDto } from "../../utils/campaign-dto";
import { ok } from "../../utils/http";
import { productNames } from "../campaigns/campaign-products";
import { asManager } from "./api-handlers";
import { notFound, type IdContext } from "./campaign-responses";
import { countRecipients } from "./list-campaigns";

export async function getCampaign(id: string) {
  const record = await db.marketingCampaign.findUnique({
    where: { campaignId: id },
    include: { campaign: true, recommendations: true },
  });
  if (!record) return null;
  const [names, recipientCount] = await Promise.all([
    productNames(record.recommendations),
    countRecipients(),
  ]);
  const nameOf = (productId: string) => names.get(productId) ?? productId;
  return {
    ...toCampaignDto(record),
    recommendations: record.recommendations
      .map(({ sourceProductId, message, productIds }) => ({
        sourceProductId,
        sourceName: nameOf(sourceProductId),
        message,
        products: productIds.map((productId) => ({
          productId,
          name: nameOf(productId),
        })),
      }))
      .sort((a, b) => a.sourceName.localeCompare(b.sourceName, "en")),
    recipientCount,
  };
}

// GET /campaigns/{id}
export function getCampaignHandler(request: Request, context: IdContext) {
  return asManager(request, "promotions:read", async () => {
    const id = campaignIdSchema.safeParse((await context.params).id);
    const campaign = id.success && (await getCampaign(id.data));
    return campaign ? ok(campaign) : notFound();
  });
}
