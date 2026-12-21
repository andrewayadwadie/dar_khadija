import type { components } from "@dar-khadija/api-client";
import { formatNumber, type Locale } from "@dar-khadija/i18n";
import { ProductCard } from "@dar-khadija/ui";
import { useTranslations } from "next-intl";
import { storedImageOptions } from "./StoredImage";

type Product = components["schemas"]["ProductCardView"];
const tones = { Sale: "sale", LowStock: "warning", New: "new", BestSeller: "hot" } as const;

/**
 * A product in a row or a grid. Not async, so it draws on the server and, for the pages Load more adds,
 * in the browser (the shop layout gives the browser the badge texts).
 */
export function StoreProductCard({
  product,
  locale,
  headingLevel,
  sizes,
  eager,
}: {
  product: Product;
  locale: Locale;
  headingLevel?: 2 | 3;
  sizes?: string;
  eager?: boolean;
}) {
  const t = useTranslations("storefront.badges");
  const images = product.images.slice(0, 5).map(({ url, width, height, alt, lqip }) => ({
    url,
    width,
    height,
    alt: alt || product.name,
    blurDataURL: lqip,
  }));
  const first = product.badges[0];
  // ProductCard already replaces the price with the sold-out notice.
  const badge =
    first && first !== "SoldOut"
      ? {
          tone: tones[first],
          label:
            first === "Sale" && product.discountPercent
              ? t("discount", {
                  percent: formatNumber(product.discountPercent / 100, locale, {
                    style: "percent",
                  }),
                })
              : t(first),
        }
      : undefined;

  return (
    <ProductCard
      locale={locale}
      href={`/${locale}/p/${product.slug}`}
      name={product.name}
      headingLevel={headingLevel}
      category={product.categoryName}
      price={product.price}
      compareAt={product.compareAtPrice ?? undefined}
      images={images}
      sizes={sizes}
      eager={eager}
      {...storedImageOptions}
      badge={badge}
      soldOut={!product.inStock}
      colors={product.colors}
      moreColors={product.moreColors}
      rating={
        product.ratingCount >= 3
          ? { value: product.ratingAverage, count: product.ratingCount }
          : undefined
      }
    />
  );
}
