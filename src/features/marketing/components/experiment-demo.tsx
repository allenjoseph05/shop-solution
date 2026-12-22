"use client";

import { useEffect, useState } from "react";
import { Button } from "@/shared/components/ui/button";
import {
  ExperimentProduct,
  type ShownProduct,
  type ShownPromotion,
} from "./experiment-product";

function visitorId() {
  const key = "marketing-visitor-id";
  const stored = localStorage.getItem(key);
  if (stored) return stored;
  const created = crypto.randomUUID();
  localStorage.setItem(key, created);
  return created;
}

/** A demo product page: shows the visitor's variant and records "Add to cart" as the conversion. */
export function ExperimentDemo({ experimentId }: { experimentId: string }) {
  const base = `/api/v1/marketing/experiments/${encodeURIComponent(experimentId)}`;
  const [shown, setShown] = useState<{
    variant: string;
    text: string;
    product?: ShownProduct;
    promotion?: ShownPromotion | null;
  } | null>(null);
  const [message, setMessage] = useState("Loading…");

  useEffect(() => {
    fetch(`${base}/assignment?visitorId=${visitorId()}`)
      .then(async (response) => {
        if (response.status === 429)
          return setMessage("Too many requests. Try again shortly.");
        if (response.status === 404)
          return setMessage("This experiment was not found.");
        if (response.status === 409)
          return setMessage(
            "This product or promotion is not available any more.",
          );
        if (!response.ok)
          return setMessage("Could not reach the server. Reload the page.");
        setShown((await response.json()).data);
        setMessage("");
      })
      .catch(() => setMessage("Could not reach the server. Reload the page."));
  }, [base]);

  async function addToCart() {
    const response = await fetch(`${base}/conversions`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ visitorId: visitorId() }),
    }).catch(() => null);
    setMessage(response?.ok ? "Added to cart." : "Could not add. Try again.");
  }

  const button = (
    <Button onClick={addToCart} className="justify-self-start">
      Add to cart
    </Button>
  );

  return (
    <main className="mx-auto grid max-w-xl gap-4 px-5 py-12">
      <h1 className="text-2xl font-semibold">Demo product</h1>
      {shown &&
        (shown.product ? (
          <ExperimentProduct
            product={shown.product}
            promotion={shown.promotion ?? null}
            text={shown.text}
            variant={shown.variant}
          >
            {shown.product.availability === "in_stock" && button}
          </ExperimentProduct>
        ) : (
          <>
            <p data-variant={shown.variant}>{shown.text}</p>
            {button}
          </>
        ))}
      <p role="status">{message}</p>
    </main>
  );
}
