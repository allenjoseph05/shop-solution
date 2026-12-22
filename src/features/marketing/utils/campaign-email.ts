import {
  personalContent,
  type PersonalOptions,
  type PersonalParts,
} from "./campaign-personalisation";
import { buildUnsubscribeLink } from "./newsletter-email";
import { renderEmailTemplate } from "./email-template";

/** Every campaign email ends with the reader's own unsubscribe link. */
export function buildCampaignEmail(
  campaign: {
    campaignId: string;
    subject: string;
    body: string;
  } & Partial<PersonalOptions>,
  baseUrl: string,
  subscriber: { id: string; token: string },
  parts: PersonalParts = {},
) {
  const { greetByName = false, suggestProducts = false } = campaign;
  const shopLink = (to?: string) => {
    const url = new URL(`/m/c/${campaign.campaignId}`, baseUrl);
    url.searchParams.set("s", subscriber.id);
    if (to) url.searchParams.set("to", to);
    return url;
  };
  return renderEmailTemplate({
    subject: campaign.subject,
    unsubscribeUrl: buildUnsubscribeLink(baseUrl, subscriber.token),
    content: [
      ...personalContent(
        campaign.body,
        { greetByName, suggestProducts },
        parts,
        ({ productId, name }) =>
          `${name}: ${shopLink(`/products/${encodeURIComponent(productId)}`)}`,
      ),
      `Visit our shop: ${shopLink()}`,
    ],
  });
}
