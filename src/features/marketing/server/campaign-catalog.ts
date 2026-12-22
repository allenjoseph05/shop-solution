import "server-only";

import { z } from "zod";
import type { RecommendedProduct } from "../utils/campaign-personalisation";
import { appBaseUrl } from "./app-base-url";

// Catalog lookups for campaigns, through the public interfaces of Search and Marketplace. Inside the app
// they answer directly. The campaign worker runs outside Next.js and cannot load their server entries
// (these include page components), so it uses the same operations over their public HTTP API.

const PARALLEL_LOOKUPS = 4;
const LOOKUP_BUDGET_MS = 10_000;
const HTTP_TIMEOUT_MS = 5_000;

const insideApp = () => Boolean(process.env.NEXT_RUNTIME);
// Loaded on first use, because a normal import would break the worker.
let search:
  | Promise<typeof import("@/features/search-recommendations/server")>
  | undefined;
let marketplace:
  Promise<typeof import("@/features/marketplace/server")> | undefined;
const loadSearch = () =>
  (search ??= import("@/features/search-recommendations/server"));
const loadMarketplace = () =>
  (marketplace ??= import("@/features/marketplace/server"));
const readHttp = (url: URL) =>
  fetch(url, { signal: AbortSignal.timeout(HTTP_TIMEOUT_MS) });

const relatedSchema = z.object({
  data: z.object({
    items: z.array(z.object({ productId: z.string(), name: z.string() })),
  }),
});

/**
 * Available products like this one, or bought together with it, by Search's own rules.
 * Empty when the product is no longer in the catalog.
 */
export async function relatedProducts(
  kind: "similar" | "also-bought",
  productId: string,
): Promise<RecommendedProduct[]> {
  const query = new URLSearchParams({
    productId,
    availability: "in_stock",
    limit: "10",
  });
  const url = new URL(`/api/v1/recommendations/${kind}?${query}`, appBaseUrl());
  let response: Response;
  if (insideApp()) {
    const { handleDiscoveryRequest } = await loadSearch();
    response = await handleDiscoveryRequest(kind, new Request(url));
  } else response = await readHttp(url);
  if (response.status === 404) return [];
  if (!response.ok) throw new Error(`${kind}: ${response.status}`);
  return relatedSchema.parse(await response.json()).data.items;
}

const productSchema = z.object({
  productId: z.string(),
  name: z.string(),
  offers: z.array(z.object({ availability: z.string() })),
});

/** The product if customers can buy it now, otherwise null. */
export async function availableProduct(
  productId: string,
): Promise<RecommendedProduct | null> {
  let answer: unknown;
  if (insideApp()) {
    const { getProduct, MarketplaceError } = await loadMarketplace();
    try {
      answer = await getProduct(productId);
    } catch (error) {
      if (error instanceof MarketplaceError && error.status === 404)
        return null;
      throw error;
    }
  } else {
    const response = await readHttp(
      new URL(
        `/api/v1/marketplace/products/${encodeURIComponent(productId)}`,
        appBaseUrl(),
      ),
    );
    if (response.status === 404) return null;
    if (!response.ok) throw new Error(`Product: ${response.status}`);
    answer = (await response.json()).data;
  }
  const product = productSchema.parse(answer);
  return product.offers.some((offer) => offer.availability === "in_stock")
    ? { productId: product.productId, name: product.name }
    : null;
}

/**
 * Looks up each id once, a few at a time. A failed lookup is left out, and no new ones start after the
 * time budget, so a slow catalog delays a campaign but never stops it.
 */
export async function lookUpAll<T>(
  ids: Iterable<string>,
  lookUp: (id: string) => Promise<T>,
) {
  const unique = [...new Set(ids)];
  const found = new Map<string, T>();
  const deadline = Date.now() + LOOKUP_BUDGET_MS;
  for (let i = 0; i < unique.length; i += PARALLEL_LOOKUPS) {
    if (Date.now() > deadline) {
      console.warn("[marketing] Catalog lookups stopped at the time limit");
      break;
    }
    await Promise.all(
      unique.slice(i, i + PARALLEL_LOOKUPS).map(async (id) => {
        const value = await optional("Catalog lookup", () => lookUp(id));
        if (value !== null) found.set(id, value);
      }),
    );
  }
  return found;
}

/** Null when it fails. Only the error's name is logged, never customer data. */
export async function optional<T>(what: string, load: () => Promise<T>) {
  try {
    return await load();
  } catch (error) {
    console.error(
      `[marketing] ${what} failed for a campaign`,
      error instanceof Error ? error.name : "UnknownError",
    );
    return null;
  }
}
