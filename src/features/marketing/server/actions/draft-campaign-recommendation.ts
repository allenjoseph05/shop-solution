import "server-only";

import { listDiscoveryOffers } from "@/features/marketplace/server";
import { db } from "@/server/db";
import {
  campaignRecommendationDraftSchema,
  type CampaignRecommendationDraftInput,
} from "../../schemas/campaign.schema";
import type { CatalogProduct } from "../../types/catalog-product";
import type { RecommendedProduct } from "../../utils/campaign-personalisation";
import { fail, invalidInput, ok, readJsonBody } from "../../utils/http";
import { MAX_SHORTLIST } from "../../utils/product-search";
import {
  selectCandidates,
  toCandidates,
} from "../../utils/recommendation-candidates";
import { relatedProducts } from "../campaigns/campaign-catalog";
import { generateCampaignRecommendation } from "../campaigns/generate-campaign-recommendation";
import { searchCatalog } from "../campaigns/search-catalog";
import { optional } from "../optional";
import { asManager } from "./api-handlers";

/** Also finds a product that is no longer sold: people who own it can still get recommendations. */
async function loadPurchased(
  productId: string,
): Promise<CatalogProduct | null> {
  const product = await db.product.findUnique({
    where: { id: productId },
    select: {
      name: true,
      attributes: true,
      category: { select: { slug: true } },
    },
  });
  if (!product) return null;
  const attributes = Object.entries(product.attributes ?? {}).filter(
    (entry): entry is [string, string] => typeof entry[1] === "string",
  );
  return {
    productId,
    name: product.name,
    category: product.category.slug,
    attributes: Object.fromEntries(attributes),
  };
}

async function loadCandidates(purchased: CatalogProduct) {
  const { productId } = purchased;
  const [offers, similar, together] = await Promise.all([
    listDiscoveryOffers("public"),
    // These make the choice better, but it also works without them.
    optional("Similar products", () => relatedProducts("similar", productId)),
    optional("Products bought together", () =>
      relatedProducts("also-bought", productId),
    ),
  ]);
  const catalog = offers
    .filter((offer) => offer.availability === "in_stock")
    .map(({ productId, name, categorySlug, attributes, description }) => ({
      productId,
      name,
      category: categorySlug,
      attributes,
      description,
    }));
  const ids = (products: RecommendedProduct[] | null) =>
    (products ?? []).map((product) => product.productId);
  const boughtTogether = ids(together);
  const found = await optional("Product search", () =>
    searchCatalog(purchased, catalog),
  );
  if (!found)
    return {
      searchedFor: [],
      candidates: selectCandidates(productId, catalog, {
        boughtTogether,
        similar: ids(similar),
      }),
    };
  // What customers really bought together comes first, then what the search found.
  const inStock = new Map(catalog.map((p) => [p.productId, p]));
  const first = boughtTogether.flatMap((id) =>
    id === productId ? [] : (inStock.get(id) ?? []),
  );
  const products = [...new Set([...first, ...found.products])];
  return {
    searchedFor: found.searches,
    candidates: toCandidates(products.slice(0, MAX_SHORTLIST), boughtTogether),
  };
}

export async function draftCampaignRecommendation({
  sourceProductId,
  subject,
  body,
}: CampaignRecommendationDraftInput) {
  const purchased = await loadPurchased(sourceProductId);
  if (!purchased) return { ok: false, reason: "product_not_found" } as const;
  const { candidates, searchedFor } = await loadCandidates(purchased);
  const result = await generateCampaignRecommendation(
    { subject, body },
    purchased,
    candidates,
  );
  if (!result.ok)
    return {
      ok: false,
      reason: result.reason === "unusable" ? "no_usable_draft" : "unavailable",
    } as const;
  return {
    ok: true,
    data: {
      sourceProductId,
      sourceName: purchased.name,
      products: result.products,
      message: result.message,
      searchedFor,
    },
  } as const;
}

// POST /campaigns/ai-recommendations (a suggestion only; nothing is saved or sent)
export function draftCampaignRecommendationHandler(request: Request) {
  return asManager(request, "promotions:write", async () => {
    const input = campaignRecommendationDraftSchema.safeParse(
      await readJsonBody(request),
    );
    if (!input.success) return invalidInput(input.error);
    const result = await draftCampaignRecommendation(input.data);
    if (result.ok) return ok(result.data);
    switch (result.reason) {
      case "product_not_found":
        return fail(404, "product_not_found", "This product does not exist.");
      case "no_usable_draft":
        return fail(
          422,
          "no_usable_draft",
          "The AI gave no usable answer for this product.",
        );
      case "unavailable":
        return fail(
          503,
          "ai_unavailable",
          "The AI is not available right now.",
        );
    }
  });
}
