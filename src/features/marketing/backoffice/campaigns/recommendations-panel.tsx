"use client";

import { useEffect, useRef, useState } from "react";
import { MAX_RECOMMENDATION_GROUPS } from "../../schemas/campaign.schema";
import { MessageBox, type Message } from "../discounts/message-box";
import { secondaryButton } from "../shared/token-classes";
import { Button } from "../ui/button";
import {
  draftRecommendation,
  fetchPurchaseGroups,
  type ApiFailure,
  type PurchaseGroup,
  type PurchaseGroups,
  type Recommendation,
} from "./campaign-client";
import { recommendationTexts as t } from "./campaign-texts";
import { GroupTitle, RecommendationCard } from "./recommendation-card";

// Recommendations for customers by the product they last bought (MAR-72). The AI suggests, the manager
// edits, and only what is saved with the campaign is ever sent.

type Props = {
  email: { subject: string; body: string };
  value: Recommendation[];
  onChange: (update: (current: Recommendation[]) => Recommendation[]) => void;
  /** True while the AI works: saving now would lose its next answers. */
  onBusyChange: (busy: boolean) => void;
  disabled: boolean;
};

type Groups = "loading" | "failed" | PurchaseGroups;

async function loadGroups(): Promise<Groups> {
  const result = await fetchPurchaseGroups();
  return result.ok ? result.data : "failed";
}

function failureText(error: ApiFailure) {
  if (error.kind === "unauthorized") return t.signedOut;
  if (error.kind === "invalid") return t.checkEmail;
  return t.aiUnavailable;
}

export function RecommendationsPanel({
  email,
  value,
  onChange,
  onBusyChange,
  disabled,
}: Props) {
  const [groups, setGroups] = useState<Groups>("loading");
  const [progress, setProgress] = useState<string | null>(null);
  const [message, setMessage] = useState<Message | null>(null);
  const [pickingFor, setPickingFor] = useState<string | null>(null);
  const request = useRef<AbortController>(undefined);

  useEffect(() => {
    void loadGroups().then(setGroups);
    return () => request.current?.abort();
  }, []);

  const busy = progress !== null;
  const blocked = disabled || busy;
  const hasEmail = Boolean(email.subject.trim() && email.body.trim());
  const full = value.length >= MAX_RECOMMENDATION_GROUPS;
  const found = typeof groups === "string" ? [] : groups.groups;
  const withoutOwn = found.filter(
    (group) => !value.some((own) => own.sourceProductId === group.productId),
  );

  /** Replaces the group's recommendation, or adds it at the end. */
  const put = (next: Recommendation) =>
    onChange((current) =>
      current.some((own) => own.sourceProductId === next.sourceProductId)
        ? current.map((own) =>
            own.sourceProductId === next.sourceProductId ? next : own,
          )
        : [...current, next],
    );
  const remove = (sourceProductId: string) =>
    onChange((current) =>
      current.filter((own) => own.sourceProductId !== sourceProductId),
    );

  /** One group after the other: the provider allows about one request per second. */
  async function draft(targets: { productId: string; name: string }[]) {
    if (blocked || !hasEmail) return;
    const controller = new AbortController();
    request.current = controller;
    const nothingFound: string[] = [];
    let failure: ApiFailure | null = null;
    setMessage(null);
    onBusyChange(true);
    for (const [index, { productId, name }] of targets.entries()) {
      setProgress(t.progress(name, index + 1, targets.length));
      const result = await draftRecommendation(
        { sourceProductId: productId, ...email },
        controller.signal,
      );
      if (controller.signal.aborted) break;
      if (result.ok && result.data.products.length) put(result.data);
      else if (
        result.ok ||
        result.error.kind === "unprocessable" ||
        result.error.kind === "not_found"
      )
        nothingFound.push(name);
      else {
        failure = result.error;
        break;
      }
    }
    setProgress(null);
    onBusyChange(false);
    if (failure) setMessage({ kind: "error", text: failureText(failure) });
    else if (nothingFound.length)
      setMessage({ kind: "info", text: t.nothingFound(nothingFound) });
  }

  const card = (own: Recommendation, group?: PurchaseGroup) => (
    <RecommendationCard
      blocked={blocked}
      canDraft={hasEmail}
      customers={group?.customers}
      key={own.sourceProductId}
      onChange={put}
      onDraft={() =>
        void draft([{ productId: own.sourceProductId, name: own.sourceName }])
      }
      onPicking={(open) => setPickingFor(open ? own.sourceProductId : null)}
      onRemove={() => remove(own.sourceProductId)}
      picking={pickingFor === own.sourceProductId}
      value={own}
    />
  );

  return (
    <section
      aria-labelledby="recommendations-heading"
      className="flex flex-col gap-[var(--space-2)] rounded-[var(--radius)] border border-[var(--color-border)] p-[var(--space-3)]"
    >
      <h2 className="font-semibold" id="recommendations-heading">
        {t.heading}
      </h2>
      <p className="text-sm text-[var(--color-muted)]">{t.intro}</p>

      {groups === "loading" ? <p>{t.loading}</p> : null}
      {groups === "failed" ? (
        <div className="flex flex-wrap items-center gap-[var(--space-2)]">
          <p>{t.groupsUnavailable}</p>
          <Button
            className={secondaryButton}
            onClick={() => {
              setGroups("loading");
              void loadGroups().then(setGroups);
            }}
            type="button"
          >
            Try again
          </Button>
        </div>
      ) : null}
      {typeof groups === "string" ? null : (
        <p>{groups.groups.length ? t.reach(groups) : t.noPurchases}</p>
      )}

      {withoutOwn.length ? (
        <div className="flex flex-wrap items-center gap-[var(--space-2)]">
          <Button
            className={secondaryButton}
            disabled={blocked || !hasEmail || full}
            onClick={() =>
              void draft(
                withoutOwn.slice(0, MAX_RECOMMENDATION_GROUPS - value.length),
              )
            }
            type="button"
          >
            {value.length ? t.draftOthers : t.draftAll}
          </Button>
          {hasEmail ? null : (
            <p className="text-sm text-[var(--color-muted)]">{t.needsEmail}</p>
          )}
        </div>
      ) : null}
      {busy ? (
        <div className="flex flex-wrap items-center gap-[var(--space-2)]">
          <p role="status">{progress}</p>
          <Button
            className={secondaryButton}
            onClick={() => request.current?.abort()}
            type="button"
          >
            Stop
          </Button>
        </div>
      ) : null}
      <MessageBox message={message} />

      <ul className="flex flex-col gap-[var(--space-2)]">
        {found.map((group) => {
          const own = value.find((r) => r.sourceProductId === group.productId);
          return own ? (
            card(own, group)
          ) : (
            <li
              className="flex flex-wrap items-center justify-between gap-[var(--space-2)] border-t border-[var(--color-border)] pt-[var(--space-2)]"
              key={group.productId}
            >
              <div>
                <GroupTitle customers={group.customers} name={group.name} />
                <p className="text-sm text-[var(--color-muted)]">
                  {t.similarOnly}
                </p>
              </div>
              <Button
                aria-label={t.chooseYourselfFor(group.name)}
                className={secondaryButton}
                disabled={blocked || full}
                onClick={() => {
                  put({
                    sourceProductId: group.productId,
                    sourceName: group.name,
                    message: t.standardMessage(group.name),
                    products: [],
                  });
                  setPickingFor(group.productId);
                }}
                type="button"
              >
                {t.chooseYourself}
              </Button>
            </li>
          );
        })}
        {value
          .filter(
            (own) => !found.some((g) => g.productId === own.sourceProductId),
          )
          .map((own) => card(own))}
      </ul>
    </section>
  );
}
