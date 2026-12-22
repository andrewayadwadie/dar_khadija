import type { Locale } from "@dar-khadija/i18n";
import { getTranslations } from "next-intl/server";
import { getSimilarProducts } from "@/lib/api";
import { ProductCardsRow, ProductCardsSection } from "./ProductCardsRow";

/** "You may also like" (007 US6, FR-007): drawn on the server, left out when nothing is related. */
export async function SimilarProducts({
  locale,
  productId,
  slug,
}: {
  locale: Locale;
  productId: number;
  slug: string;
}) {
  const [products, t] = await Promise.all([
    getSimilarProducts(locale, productId, slug),
    getTranslations({ locale, namespace: "storefront.product" }),
  ]);
  if (products.length === 0) return null;
  return (
    <ProductCardsSection id="similar-products" title={t("similar")}>
      <ProductCardsRow products={products} locale={locale} />
    </ProductCardsSection>
  );
}
