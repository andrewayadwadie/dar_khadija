import type { Locale } from "@dar-khadija/i18n";
import type { Product } from "schema-dts";
import type { ProductDetailView } from "@/lib/api";
import { breadcrumbList, JsonLd } from "@/lib/seo/jsonld";
import { absoluteUrl } from "@/lib/metadata";

type Props = {
  brand: string;
  product: Pick<
    ProductDetailView,
    "name" | "shortDescription" | "seo" | "price" | "currency" | "images" | "variants" | "rating"
  >;
  locale: Locale;
  breadcrumbs: { label: string; href: string }[];
};

export function ProductJsonLd({ product, locale, breadcrumbs, brand }: Props) {
  const url = absoluteUrl(product.seo.alternates[locale]);
  const available = product.variants.some(({ stock }) => stock === "inStock" || stock === "low");
  const { average, count } = product.rating;
  const item: Product = {
    "@type": "Product",
    name: product.name,
    brand: { "@type": "Brand", name: brand },
    description: product.shortDescription ?? undefined,
    image: product.images.length ? product.images.map(({ url }) => absoluteUrl(url)) : undefined,
    offers: {
      "@type": "Offer",
      url,
      price: product.price,
      priceCurrency: product.currency,
      availability: available ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
    },
    aggregateRating:
      count >= 3
        ? { "@type": "AggregateRating", ratingValue: average, ratingCount: count }
        : undefined,
  };
  const trail = breadcrumbList([...breadcrumbs, { label: product.name, href: url }]);
  return <JsonLd items={[item, trail]} />;
}
