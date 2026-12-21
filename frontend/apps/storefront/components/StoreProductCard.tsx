import type { components } from "@dar-khadija/api-client";
import { formatNumber, type Locale } from "@dar-khadija/i18n";
import { ProductCard } from "@dar-khadija/ui";
import { useTranslations } from "next-intl";
import { FavoriteButton } from "./card/FavoriteButton";
import { QuickAdd } from "./card/QuickAdd";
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
  // The server sends at most two, in priority order. A sold-out card shows only the notice
  // ProductCard puts in place of the price: a discount on something she cannot buy is noise.
  const badges = product.inStock
    ? product.badges.flatMap((badge) =>
        badge === "SoldOut" ? [] : [{ tone: tones[badge], label: badgeLabel(badge) }],
      )
    : [];

  function badgeLabel(badge: Exclude<Product["badges"][number], "SoldOut">) {
    if (badge === "Sale" && product.discountPercent) {
      const percent = formatNumber(product.discountPercent / 100, locale, { style: "percent" });
      return t("discount", { percent });
    }
    if (badge === "LowStock" && product.lowStockLeft) {
      const left = formatNumber(product.lowStockLeft, locale);
      return t("lowStockLeft", { count: product.lowStockLeft, left });
    }
    return t(badge);
  }

  const href = `/${locale}/p/${product.slug}`;
  return (
    <ProductCard
      locale={locale}
      href={href}
      name={product.name}
      headingLevel={headingLevel}
      category={product.categoryName}
      price={product.price}
      compareAt={product.compareAtPrice ?? undefined}
      images={images}
      sizes={sizes}
      eager={eager}
      {...storedImageOptions}
      badges={badges}
      wishAction={<FavoriteButton productId={product.id} name={product.name} />}
      addAction={
        <QuickAdd
          id={product.id}
          locale={locale}
          price={product.price}
          compareAt={product.compareAtPrice ?? undefined}
          href={href}
          inStock={product.inStock}
          hasVariants={product.hasVariants}
          defaultVariantId={product.defaultVariantId}
        />
      }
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
