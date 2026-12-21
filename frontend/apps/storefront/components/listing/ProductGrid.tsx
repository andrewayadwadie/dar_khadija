import type { components } from "@dar-khadija/api-client";
import type { Locale } from "@dar-khadija/i18n";
import { Stagger, StaggerItem } from "@dar-khadija/motion";
import { StoreProductCard } from "../StoreProductCard";

type Product = components["schemas"]["ProductCardView"];

/** The columns every listing uses: 2 on phones, 3 on tablets, 4 on wide screens. ListingSkeleton matches them. */
export const gridClass = "grid grid-cols-2 gap-3 md:grid-cols-3 md:gap-5 lg:grid-cols-4 lg:gap-6";

/** A listing's cards, shown one after the other as the grid comes into view. */
export function ProductGrid({
  products,
  locale,
  label,
}: {
  products: Product[];
  locale: Locale;
  label: string;
}) {
  return (
    <Stagger as="ul" className={gridClass} aria-label={label}>
      {products.map((product) => (
        <StaggerItem as="li" key={product.id} className="min-w-0 wrap-anywhere">
          <StoreProductCard product={product} locale={locale} headingLevel={2} />
        </StaggerItem>
      ))}
    </Stagger>
  );
}
