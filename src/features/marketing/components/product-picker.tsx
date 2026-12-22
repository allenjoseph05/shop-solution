"use client";

import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { Input } from "@/shared/components/ui/input";
import { Label } from "@/shared/components/ui/label";
import type { ShownProduct, ShownPromotion } from "./experiment-product";

export type PickedOffer = ShownProduct & {
  offerId: string;
  productId: string;
  promotions: (ShownPromotion & { promotionId: string })[];
};

const TYPING_PAUSE_MS = 250;

/** One field: suggests public products by name or product ID while the manager types. */
export function ProductPicker({
  onPick,
  disabled = false,
}: {
  /** null when the text changes, so an old choice is never used with a new text. */
  onPick: (offer: PickedOffer | null) => void;
  disabled?: boolean;
}) {
  const [text, setText] = useState("");
  const [offers, setOffers] = useState<PickedOffer[]>([]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [hint, setHint] = useState("");
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const request = useRef<AbortController>(undefined);

  function stop() {
    clearTimeout(timer.current);
    request.current?.abort();
  }
  useEffect(() => stop, []);

  function suggest(query: string, delay: number) {
    stop();
    setActive(-1);
    setOpen(true);
    setHint("Searching…");
    const controller = new AbortController();
    request.current = controller;
    timer.current = setTimeout(async () => {
      let found: PickedOffer[] | null = null;
      try {
        const response = await fetch(
          `/api/v1/marketing/experiments/offers?${new URLSearchParams({ q: query.trim() })}`,
          { signal: controller.signal },
        );
        if (response.ok) found = (await response.json()).data;
      } catch {
        // Handled below; an aborted request is ignored.
      }
      if (controller.signal.aborted) return;
      setOffers(found ?? []);
      setHint(
        !found
          ? "Could not load products. Try again."
          : found.length
            ? `${found.length} ${found.length === 1 ? "product" : "products"}. Use the arrow keys and Enter, or click.`
            : "No product on sale has this name or ID.",
      );
    }, delay);
  }

  function pick(offer: PickedOffer) {
    stop();
    setText(offer.name);
    setOpen(false);
    setActive(-1);
    setHint(`Chosen: ${offer.name}, product ID ${offer.productId}.`);
    onPick(offer);
  }

  function onKeyDown(event: KeyboardEvent) {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (!open) return suggest(text, 0);
      if (!offers.length) return;
      const step = event.key === "ArrowDown" ? 1 : -1;
      setActive((now) =>
        now < 0
          ? step > 0
            ? 0
            : offers.length - 1
          : (now + step + offers.length) % offers.length,
      );
    } else if (event.key === "Enter") {
      // Never submit the form from here.
      event.preventDefault();
      if (open && offers[active]) pick(offers[active]);
    } else if (event.key === "Escape") setOpen(false);
  }

  const showList = open && offers.length > 0;
  return (
    <div className="relative grid gap-1">
      <Label htmlFor="creative-product">Product</Label>
      <Input
        id="creative-product"
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={showList}
        aria-controls="creative-product-list"
        aria-activedescendant={
          showList && active >= 0 ? `creative-product-${active}` : undefined
        }
        aria-describedby="creative-product-hint"
        autoComplete="off"
        placeholder="Type a product name or ID"
        maxLength={100}
        value={text}
        disabled={disabled}
        onFocus={() => {
          if (!text) suggest("", 0);
        }}
        onChange={(event) => {
          setText(event.target.value);
          setOffers([]);
          onPick(null);
          suggest(event.target.value, TYPING_PAUSE_MS);
        }}
        onBlur={() => setOpen(false)}
        onKeyDown={onKeyDown}
      />
      <ul
        id="creative-product-list"
        role="listbox"
        aria-label="Products"
        hidden={!showList}
        className="absolute top-full z-10 mt-1 max-h-80 w-full overflow-y-auto rounded-md border bg-card shadow-lg"
      >
        {offers.map((offer, index) => (
          <li
            key={offer.offerId}
            id={`creative-product-${index}`}
            role="option"
            aria-selected={index === active}
            // Keeps the focus in the field, so the click arrives before the list closes.
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => pick(offer)}
            className={`cursor-pointer px-3 py-2 text-sm hover:bg-accent ${index === active ? "bg-accent" : ""}`}
          >
            <span className="flex justify-between gap-3">
              <span className="min-w-0 font-medium break-words">
                {offer.name}
              </span>
              <span className="shrink-0 tabular-nums">
                {offer.price.toFixed(2)} {offer.currency}
              </span>
            </span>
            <span className="block text-xs break-all text-muted-foreground">
              Product ID: {offer.productId}
            </span>
          </li>
        ))}
      </ul>
      <p
        id="creative-product-hint"
        aria-live="polite"
        className="min-h-5 text-sm text-muted-foreground"
      >
        {hint}
      </p>
    </div>
  );
}
