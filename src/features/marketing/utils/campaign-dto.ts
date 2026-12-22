import type { Campaign, MarketingCampaign } from "@/generated/prisma/client";

export function toCampaignDto(
  record: MarketingCampaign & { campaign: Pick<Campaign, "name"> },
) {
  return {
    id: record.campaignId,
    name: record.campaign.name,
    subject: record.subject,
    body: record.body,
    greetByName: record.greetByName,
    suggestProducts: record.suggestProducts,
    status: record.status,
    scheduledAt: record.scheduledAt?.toISOString() ?? null,
    sentAt: record.sentAt?.toISOString() ?? null,
  };
}
