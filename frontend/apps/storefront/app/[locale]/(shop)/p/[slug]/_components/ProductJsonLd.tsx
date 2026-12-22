import type { Locale } from "@dar-khadija/i18n";
import type { BreadcrumbList, Graph, Product } from "schema-dts";
import type { ProductDetailView } from "@/lib/api";
import { siteAddress } from "@/lib/metadata";

type Props = {
  product: Pick<
    ProductDetailView,
    "name" | "shortDescription" | "seo" | "price" | "currency" | "images" | "variants" | "rating"
  >;
  locale: Locale;
  breadcrumbs: { label: string; href: string }[];
};

export function ProductJsonLd({ product, locale, breadcrumbs }: Props) {
  const base = siteAddress() ?? new URL("http://localhost:3000");
  const absolute = (path: string) => new URL(path, base).href;
  const url = absolute(product.seo.alternates[locale]);
  const available = product.variants.some(({ stock }) => stock === "inStock" || stock === "low");
  const { average, count } = product.rating;
  const item: Product = {
    "@type": "Product",
    name: product.name,
    description: product.shortDescription ?? undefined,
    image: product.images.length ? product.images.map(({ url }) => absolute(url)) : undefined,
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
  const trail: BreadcrumbList = {
    "@type": "BreadcrumbList",
    itemListElement: [...breadcrumbs, { label: product.name, href: url }].map(
      ({ label, href }, index) => ({
        "@type": "ListItem",
        name: label,
        item: absolute(href),
        position: index + 1,
      }),
    ),
  };
  const graph: Graph = { "@context": "https://schema.org", "@graph": [item, trail] };

  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(graph).replace(/</g, "\\u003c") }}
    />
  );
}
