import type { Locale } from "@dar-khadija/i18n";
import { RevealWords } from "@dar-khadija/motion";
import { FavoriteButton } from "@/components/card/FavoriteButton";
import type { ProductDetailView } from "@/lib/api";
import { PriceBlock } from "./PriceBlock";
import { RatingSummary } from "./RatingSummary";

/** The top of the info column: name, favourite, rating, short description and price. */
export function ProductInfo({ locale, product }: { locale: Locale; product: ProductDetailView }) {
  return (
    <header className="grid gap-3">
      <div className="flex items-start justify-between gap-3">
        <h1 className="font-display text-heading-1 wrap-anywhere text-ink-heading">
          <RevealWords>{product.name}</RevealWords>
        </h1>
        <div className="shrink-0 pt-1">
          <FavoriteButton productId={product.id} name={product.name} />
        </div>
      </div>
      <RatingSummary locale={locale} rating={product.rating} />
      {product.shortDescription && (
        <p className="wrap-anywhere text-body-lg text-ink-muted">{product.shortDescription}</p>
      )}
      <PriceBlock
        amount={product.price}
        compareAt={product.compareAtPrice ?? undefined}
        locale={locale}
      />
    </header>
  );
}
