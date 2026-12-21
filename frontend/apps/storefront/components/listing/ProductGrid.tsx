import type { components } from "@dar-khadija/api-client";
import type { Locale } from "@dar-khadija/i18n";
import { Stagger, StaggerItem } from "@dar-khadija/motion";
import { StoreProductCard } from "../StoreProductCard";
import { cellClass, gridClass } from "./grid";
import { LoadMore, type LoadMoreProps } from "./LoadMore";

type Product = components["schemas"]["ProductCardView"];

/** What a grid with Load more needs besides its cards. */
export type MoreOptions = Omit<LoadMoreProps, "locale" | "label" | "children">;

/**
 * A listing's cards, shown one after the other as the grid comes into view. With `more`, the grid is
 * Load more's, which adds the next pages to the same list.
 */
export function ProductGrid({
  products,
  locale,
  label,
  more,
}: {
  products: Product[];
  locale: Locale;
  label: string;
  more?: MoreOptions;
}) {
  // The first two covers are in the first row at every column count.
  const items = products.map((product, index) => (
    <StaggerItem as="li" key={product.id} className={cellClass}>
      <StoreProductCard product={product} locale={locale} headingLevel={2} eager={index < 2} />
    </StaggerItem>
  ));

  return more ? (
    <LoadMore {...more} locale={locale} label={label}>
      {items}
    </LoadMore>
  ) : (
    <Stagger as="ul" className={gridClass} aria-label={label}>
      {items}
    </Stagger>
  );
}
