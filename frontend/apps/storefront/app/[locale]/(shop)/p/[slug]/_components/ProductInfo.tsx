import type { Locale } from "@dar-khadija/i18n";
import { Price } from "@dar-khadija/ui";
import { FavoriteButton } from "@/components/card/FavoriteButton";
import type { ProductDetailView } from "@/lib/api";

/** The top of the info column: name, favourite, short description and price. */
export function ProductInfo({ locale, product }: { locale: Locale; product: ProductDetailView }) {
  return (
    <header className="grid gap-3">
      <div className="flex items-start justify-between gap-3">
        <h1 className="font-display text-heading-1 wrap-anywhere text-ink-heading">
          {product.name}
        </h1>
        <div className="shrink-0 pt-1">
          <FavoriteButton productId={product.id} name={product.name} />
        </div>
      </div>
      {product.shortDescription && (
        <p className="wrap-anywhere text-body-lg text-ink-muted">{product.shortDescription}</p>
      )}
      <Price
        amount={product.price}
        compareAt={product.compareAtPrice ?? undefined}
        size="lg"
        locale={locale}
      />
    </header>
  );
}
