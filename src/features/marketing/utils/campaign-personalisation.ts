// The personal parts of a campaign email (MAR-72). Pure rules, shared by sending and the preview.

export const MAX_RECOMMENDATIONS = 3;
export const RECOMMENDATION_TEXT_MAX = 300;

export type PersonalOptions = {
  greetByName: boolean;
  suggestProducts: boolean;
};
export type RecommendedProduct = { productId: string; name: string };
/** Approved by a manager for everyone who last bought `sourceProductId`. */
export type GroupRecommendation = {
  sourceProductId: string;
  message: string;
  products: RecommendedProduct[];
};
/** What one reader gets. Guests get nothing personal. */
export type PersonalParts = {
  firstName?: string | null;
  /** Null when the products come from the similar-product rule. */
  message?: string | null;
  products?: RecommendedProduct[];
};

/** The first word of the account name, or null unless it is a plain name (never a link or code). */
export function firstNameOf(name: string | null | undefined) {
  const first = name?.trim().split(/\s+/)[0] ?? "";
  return /^\p{L}[\p{L}\p{M}'’-]{0,39}$/u.test(first) ? first : null;
}

/** The email's paragraphs: greeting, the text everyone gets, then the recommendation. */
export function personalContent(
  body: string,
  options: PersonalOptions,
  { firstName, message, products = [] }: PersonalParts,
  productLine: (product: RecommendedProduct) => string,
) {
  const content = [body];
  if (options.greetByName)
    content.unshift(firstName ? `Hi ${firstName},` : "Hello,");
  if (options.suggestProducts && products.length)
    content.push(
      [message ?? "You might also like:", ...products.map(productLine)].join(
        "\n",
      ),
    );
  return content;
}

/**
 * The approved recommendation for the customer's last purchase. Without one, or when they already have
 * all of its products, similar products of their recent purchases. Never something they already bought.
 */
export function recommendFor(
  { recent, bought }: { recent: string[]; bought: ReadonlySet<string> },
  approved: ReadonlyMap<string, GroupRecommendation>,
  similar: ReadonlyMap<string, RecommendedProduct[]>,
): Pick<PersonalParts, "message" | "products"> {
  const isNew = (product: RecommendedProduct) => !bought.has(product.productId);
  const group = approved.get(recent[0]);
  const chosen = group?.products.filter(isNew) ?? [];
  if (group && chosen.length)
    return { message: group.message, products: chosen };
  const picked = new Map(
    recent
      .flatMap((id) => similar.get(id) ?? [])
      .filter(isNew)
      .map((product) => [product.productId, product]),
  );
  return {
    message: null,
    products: [...picked.values()].slice(0, MAX_RECOMMENDATIONS),
  };
}
