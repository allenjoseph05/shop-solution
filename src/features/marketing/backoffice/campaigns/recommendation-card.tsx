"use client";

import { useState } from "react";
import { cn } from "@/shared/utils/cn";
import { ProductPicker } from "../../components/product-picker";
import {
  MAX_RECOMMENDATIONS,
  RECOMMENDATION_TEXT_MAX,
} from "../../utils/campaign-personalisation";
import { inputBox, secondaryButton } from "../shared/token-classes";
import { Button } from "../ui/button";
import type { Recommendation } from "./campaign-client";
import { recommendationTexts as t } from "./campaign-texts";

export function GroupTitle({
  name,
  customers,
}: {
  name: string;
  customers?: number;
}) {
  return (
    <h3 className="font-medium">
      {t.lastBought(name)}
      {customers === undefined ? null : (
        <span className="font-normal text-[var(--color-muted)]">
          {" "}
          · {t.customers(customers)}
        </span>
      )}
    </h3>
  );
}

type Props = {
  value: Recommendation;
  customers?: number;
  blocked: boolean;
  canDraft: boolean;
  picking: boolean;
  onPicking: (open: boolean) => void;
  onChange: (next: Recommendation) => void;
  onDraft: () => void;
  onRemove: () => void;
};

/** One group: the text and the products its customers get, all editable. */
export function RecommendationCard({
  value,
  customers,
  blocked,
  canDraft,
  picking,
  onPicking,
  onChange,
  onDraft,
  onRemove,
}: Props) {
  const { sourceProductId, sourceName, message, products, searchedFor } = value;
  const id = `recommendation-${sourceProductId}`;
  const [hint, setHint] = useState("");

  function add(product: { productId: string; name: string }) {
    if (product.productId === sourceProductId) return setHint(t.alreadyOwned);
    if (products.some((p) => p.productId === product.productId))
      return setHint(t.alreadyListed);
    setHint("");
    onPicking(false);
    onChange({
      ...value,
      products: [
        ...products,
        { productId: product.productId, name: product.name },
      ],
    });
  }

  return (
    <li
      aria-label={t.lastBought(sourceName)}
      className="flex flex-col gap-[var(--space-2)] border-t border-[var(--color-border)] pt-[var(--space-2)]"
    >
      <GroupTitle customers={customers} name={sourceName} />
      <label className="text-sm font-medium" htmlFor={id}>
        {t.message}
      </label>
      <textarea
        aria-invalid={message.trim() ? undefined : true}
        className={cn(inputBox, "min-h-20")}
        disabled={blocked}
        id={id}
        maxLength={RECOMMENDATION_TEXT_MAX}
        onChange={(event) =>
          onChange({ ...value, message: event.target.value })
        }
        value={message}
      />
      {products.length ? (
        <ul className="flex flex-col gap-[var(--space-1)]">
          {products.map(({ productId, name, reason }) => (
            <li
              className="flex items-baseline justify-between gap-[var(--space-2)]"
              key={productId}
            >
              <span className="min-w-0 break-words">
                {name}
                {reason ? (
                  <span className="block text-sm text-[var(--color-muted)]">
                    {t.reason(reason)}
                  </span>
                ) : null}
              </span>
              <button
                aria-label={`Remove ${name}`}
                className="min-h-10 shrink-0 text-sm text-[var(--color-primary)] underline"
                disabled={blocked}
                onClick={() =>
                  onChange({
                    ...value,
                    products: products.filter((p) => p.productId !== productId),
                  })
                }
                type="button"
              >
                Remove
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-[var(--color-error)]">{t.noProducts}</p>
      )}
      {searchedFor?.length ? (
        <p className="text-sm text-[var(--color-muted)]">
          {t.searchedFor(searchedFor)}
        </p>
      ) : null}
      {picking ? (
        <div>
          <ProductPicker
            disabled={blocked}
            onPick={(offer) => {
              if (offer) add(offer);
              else setHint("");
            }}
          />
          <p aria-live="polite" className="text-sm text-[var(--color-error)]">
            {hint}
          </p>
        </div>
      ) : null}
      <div className="flex flex-wrap gap-[var(--space-2)]">
        {picking || products.length < MAX_RECOMMENDATIONS ? (
          <Button
            className={secondaryButton}
            disabled={blocked}
            onClick={() => {
              setHint("");
              onPicking(!picking);
            }}
            type="button"
          >
            {picking ? "Close search" : "Add product"}
          </Button>
        ) : null}
        <Button
          className={secondaryButton}
          disabled={blocked || !canDraft}
          onClick={onDraft}
          type="button"
        >
          {t.draftAgain}
        </Button>
        <Button
          className={secondaryButton}
          disabled={blocked}
          onClick={onRemove}
          type="button"
        >
          {t.leaveOut}
        </Button>
      </div>
    </li>
  );
}
