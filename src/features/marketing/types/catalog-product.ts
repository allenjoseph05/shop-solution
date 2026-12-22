/** A product, as the search and the recommendations for campaigns see it. */
export type CatalogProduct = {
  productId: string;
  name: string;
  category: string;
  attributes: Record<string, string>;
  /** Only searched, never shown to the model: sellers write it, and it can be long. */
  description?: string;
};
