"use client";

import { useState } from "react";
import {
  personalContent,
  type PersonalOptions,
  type PersonalParts,
} from "../../utils/campaign-personalisation";
import { EmailFrame } from "../shared/email-frame";
import { inputBox } from "../shared/token-classes";
import type { Recommendation } from "./campaign-client";
import { campaignTexts } from "./campaign-texts";

// Made-up data: a preview never shows a real customer.
const firstName = "Anna";
const sampleCustomer: PersonalParts = {
  firstName,
  products: ["Wool socks", "Boot care kit", "Backpack"].map((name) => ({
    productId: name,
    name,
  })),
};
const t = campaignTexts.personal;

/** The email as a subscriber will see it: subject plus the body in the sandboxed frame. */
export function CampaignPreview({
  subject,
  body,
  recommendations = [],
  ...options
}: {
  subject: string;
  body: string;
  recommendations?: Recommendation[];
} & PersonalOptions) {
  const [reader, setReader] = useState("known");
  const groups = options.suggestProducts ? recommendations : [];
  const group = groups.find((g) => g.sourceProductId === reader);
  const parts: PersonalParts =
    reader === "guest"
      ? {}
      : group
        ? { firstName, message: group.message, products: group.products }
        : sampleCustomer;
  const personal = options.greetByName || options.suggestProducts;
  const content = personalContent(
    body,
    options,
    parts,
    ({ name }) => `${name}: (link to the product)`,
  ).join("\n\n");
  return (
    <section
      aria-label="Preview"
      className="flex flex-col gap-[var(--space-2)]"
    >
      <h2 className="font-semibold">Preview</h2>
      {personal ? (
        <label className="flex flex-wrap items-center gap-[var(--space-2)] text-sm">
          {t.previewAs}
          <select
            className={inputBox}
            onChange={(event) => setReader(event.target.value)}
            value={reader === "guest" || group ? reader : "known"}
          >
            <option value="known">{t.known}</option>
            <option value="guest">{t.guest}</option>
            {groups.map(({ sourceProductId, sourceName }) => (
              <option key={sourceProductId} value={sourceProductId}>
                {t.lastBought(sourceName)}
              </option>
            ))}
          </select>
        </label>
      ) : null}
      <p>
        <span className="text-[var(--color-muted)]">Subject: </span>
        <span className="font-medium">{subject.trim() || "(no subject)"}</span>
      </p>
      <EmailFrame body={content} title="Email preview" />
      <p className="text-sm text-[var(--color-muted)]">
        {personal ? `${t.sample} ` : ""}
        {campaignTexts.previewNote}
      </p>
    </section>
  );
}
