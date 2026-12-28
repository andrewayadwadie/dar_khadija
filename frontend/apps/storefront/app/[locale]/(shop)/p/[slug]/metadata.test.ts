// @vitest-environment node
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ProductDetailView } from "@/lib/api";
import { createProductMetadata } from "@/lib/metadata";
import { ProductJsonLd } from "./_components/ProductJsonLd";

vi.mock("@/lib/api", () => ({
  getPublicSettings: async () => ({
    brandName: "دار خديجة",
    seoDefaults: { title: null, description: null, imageUrl: "https://cdn.test/store.webp" },
  }),
}));
vi.mock("next-intl/server", () => ({
  getTranslations: async () => (key: string) => key,
}));

const origin = "https://shop.example";
const paths = { ar: "/ar/p/silk-dress", en: "/en/p/silk-dress" };
const cover = {
  url: "/uploads/cover.webp",
  width: 900,
  height: 1200,
  lqip: "",
  alt: "فستان حرير",
  colorId: null,
};
const variant = { id: 1, colorId: null, sizeId: null, price: 1475.5, stock: "out" } as const;
const product = {
  slug: "silk-dress",
  name: "فستان حرير",
  shortDescription: "قماش ناعم",
  seo: {
    title: "فستان حرير طويل",
    description: "فستان للمناسبات",
    ogImage: cover.url,
    alternates: paths,
  },
  price: 1475.5,
  currency: "EGP",
  images: [cover, { ...cover, url: "https://cdn.test/back.webp" }],
  variants: [variant, { ...variant, id: 2, stock: "low", lowStockCount: 2 }],
  rating: { average: 4.3, count: 3, stars: [0, 0, 0, 2, 1] },
} satisfies Pick<
  ProductDetailView,
  | "slug"
  | "name"
  | "shortDescription"
  | "seo"
  | "price"
  | "currency"
  | "images"
  | "variants"
  | "rating"
>;
const breadcrumbs = [
  { label: "الرئيسية", href: "/ar" },
  { label: "ملابس", href: "/ar/c/clothes" },
  { label: "فساتين", href: "/ar/c/dresses" },
];

function renderProduct(overrides: Partial<typeof product> = {}) {
  const html = renderToStaticMarkup(
    createElement(ProductJsonLd, {
      product: { ...product, ...overrides },
      locale: "ar",
      breadcrumbs,
      brand: "دار خديجة",
    }),
  );
  const script = html.match(/^<script type="application\/ld\+json">(.*)<\/script>$/s)?.[1];
  if (!script) throw new Error("Missing product JSON-LD script");
  return { html, json: JSON.parse(script) };
}

beforeEach(() => vi.stubEnv("SITE_URL", origin));
afterEach(() => vi.unstubAllEnvs());

describe("product metadata", () => {
  it("uses the localized SEO fields, current canonical URL and first gallery image", async () => {
    expect(await createProductMetadata(product, "ar")).toMatchObject({
      title: { absolute: "فستان حرير طويل" },
      description: "فستان للمناسبات",
      alternates: { canonical: paths.ar, languages: { ...paths, "x-default": paths.ar } },
      openGraph: {
        title: "فستان حرير طويل",
        description: "فستان للمناسبات",
        url: paths.ar,
        images: expect.stringMatching(/^\/api\/share-image\/product\/silk-dress\?v=/),
        locale: "ar",
      },
    });
  });

  it("falls back to the product name and short description in English", async () => {
    const english = {
      ...product,
      name: "Silk dress",
      shortDescription: "Soft silk",
      seo: { ...product.seo, title: null, description: null },
    };
    expect(await createProductMetadata(english, "en")).toMatchObject({
      title: "Silk dress",
      description: "Soft silk",
      alternates: { canonical: paths.en, languages: paths },
      openGraph: { title: "Silk dress", description: "Soft silk", url: paths.en, locale: "en" },
    });
  });
});

describe("product JSON-LD", () => {
  it("describes the buyable product, offer, rating and localized breadcrumb trail", () => {
    expect(renderProduct().json).toMatchObject({
      "@context": "https://schema.org",
      "@graph": [
        {
          "@type": "Product",
          name: product.name,
          brand: { "@type": "Brand", name: "دار خديجة" },
          description: product.shortDescription,
          image: [origin + cover.url, "https://cdn.test/back.webp"],
          offers: {
            "@type": "Offer",
            url: origin + paths.ar,
            price: 1475.5,
            priceCurrency: "EGP",
            availability: "https://schema.org/InStock",
          },
          aggregateRating: { "@type": "AggregateRating", ratingValue: 4.3, ratingCount: 3 },
        },
        {
          "@type": "BreadcrumbList",
          itemListElement: [
            { "@type": "ListItem", position: 1, name: "الرئيسية", item: origin + "/ar" },
            { position: 2, name: "ملابس", item: origin + "/ar/c/clothes" },
            { position: 3, name: "فساتين", item: origin + "/ar/c/dresses" },
            { position: 4, name: product.name, item: origin + paths.ar },
          ],
        },
      ],
    });
  });

  it("marks an entirely sold-out product and omits a rating below the display threshold", () => {
    const { json } = renderProduct({
      variants: [variant],
      rating: { average: 5, count: 2, stars: [0, 0, 0, 0, 2] },
    });
    expect(json["@graph"][0].offers.availability).toBe("https://schema.org/OutOfStock");
    expect(json["@graph"][0]).not.toHaveProperty("aggregateRating");
  });

  it("escapes less-than signs and preserves the product text when parsed", () => {
    const name = "Silk < linen";
    const { html, json } = renderProduct({ name });
    expect(html).toContain("Silk \\u003c linen");
    expect(json["@graph"][0].name).toBe(name);
  });
});
