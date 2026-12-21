import type { components } from "@dar-khadija/api-client";
import { formatNumber, type Locale } from "@dar-khadija/i18n";
import { ProductCard } from "@dar-khadija/ui";
import { getTranslations } from "next-intl/server";

type Product = components["schemas"]["ProductCardView"];
const tones = { Sale: "sale", LowStock: "warning", New: "new", BestSeller: "hot" } as const;

export async function StoreProductCard({
  product,
  locale,
  headingLevel,
}: {
  product: Product;
  locale: Locale;
  headingLevel?: 2 | 3;
}) {
  const t = await getTranslations({ locale, namespace: "storefront.badges" });
  const cover = product.images[0];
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
      image={cover?.url}
      imageAlt={cover?.alt ?? product.name}
      blurDataURL={cover?.lqip}
      unoptimized={!process.env.IMAGES_ADDRESS}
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
