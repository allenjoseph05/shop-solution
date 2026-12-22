export type ShownProduct = {
  name: string;
  price: number;
  priceVaries: boolean;
  currency: string;
  availability: string;
  imageUrl: string | null;
  productUrl: string;
};
export type ShownPromotion = {
  name: string;
  label: string;
  validTo: string | null;
};

/** The live product around an experiment text: the same card in the preview and on the demo page. */
export function ExperimentProduct({
  product,
  promotion,
  text,
  variant,
  children,
}: {
  product: ShownProduct;
  promotion: ShownPromotion | null;
  text: string;
  variant?: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="grid gap-3 rounded-xl border bg-card p-4">
      {product.imageUrl ? (
        // Seller images can come from any host, so next/image cannot optimise them.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={product.imageUrl}
          alt={product.name}
          className="aspect-[4/3] w-full rounded-md object-contain"
        />
      ) : (
        <div className="grid aspect-[4/3] place-items-center rounded-md bg-muted text-sm text-muted-foreground">
          No product image
        </div>
      )}
      <p className="font-semibold break-words">{product.name}</p>
      <p data-variant={variant} className="break-words">
        {text}
      </p>
      <p className="tabular-nums">
        {product.priceVaries && "From "}
        {product.price.toFixed(2)} {product.currency}
      </p>
      {promotion && (
        <p className="text-sm text-link">
          {promotion.name}: {promotion.label}
          {promotion.validTo && ` until ${promotion.validTo.slice(0, 10)}`}
        </p>
      )}
      {product.availability !== "in_stock" && (
        <p className="text-sm text-muted-foreground">Out of stock</p>
      )}
      {children}
    </div>
  );
}
