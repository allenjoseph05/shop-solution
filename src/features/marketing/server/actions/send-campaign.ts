import "server-only";

import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/server/db";
import { campaignIdSchema } from "../../schemas/campaign.schema";
import { buildCampaignEmail } from "../../utils/campaign-email";
import { ok } from "../../utils/http";
import { appBaseUrl } from "../app-base-url";
import { loadPersonalParts } from "../campaigns/campaign-personalisation";
import { notDraft, type IdContext } from "./campaign-responses";

/**
 * Stores one outbox email per subscribed person. The status change comes first and only matches a
 * campaign that was not sent, so two calls at once cannot send it twice. Returns null if it did not match.
 */
export async function sendCampaign(
  id: string,
  from: Prisma.MarketingCampaignWhereInput = { status: "draft" },
) {
  // Read before the transaction, so slow lookups never hold it open.
  const draft = await db.marketingCampaign.findFirst({
    where: { ...from, campaignId: id },
    select: { greetByName: true, suggestProducts: true, recommendations: true },
  });
  if (!draft) return null;
  const personalise = await loadPersonalParts(draft);
  return db.$transaction(async (tx) => {
    const { count } = await tx.marketingCampaign.updateMany({
      where: { ...from, campaignId: id },
      data: { status: "sent", sentAt: new Date() },
    });
    if (!count) return null;
    const campaign = await tx.marketingCampaign.findUniqueOrThrow({
      where: { campaignId: id },
      include: { recommendations: true },
    });
    // The texts come from this read, in case someone saved the draft during the lookups.
    const partsOf = personalise(campaign.recommendations);
    const subscribers = await tx.newsletterSubscriber.findMany({
      where: { status: "subscribed" },
      select: { id: true, email: true, token: true, customerId: true },
    });
    const base = appBaseUrl();
    await tx.marketingOutboxEmail.createMany({
      data: subscribers.map((subscriber) => ({
        kind: "campaign" as const,
        to: subscriber.email,
        ...buildCampaignEmail(
          campaign,
          base,
          subscriber,
          partsOf(subscriber.customerId),
        ),
        campaignId: id,
        subscriberId: subscriber.id,
      })),
    });
    return {
      campaignId: id,
      status: "sent" as const,
      recipientCount: subscribers.length,
    };
  });
}

// POST /campaigns/{id}/send
export async function sendCampaignHandler(
  request: Request,
  context: IdContext,
) {
  const { asManager } = await import("./api-handlers");
  return asManager(request, "promotions:write", async () => {
    const id = campaignIdSchema.safeParse((await context.params).id);
    const sent = id.success && (await sendCampaign(id.data));
    return sent ? ok(sent) : notDraft();
  });
}
