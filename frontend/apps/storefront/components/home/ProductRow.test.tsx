import type { components } from "@dar-khadija/api-client";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { CategoryRows } from "./CategoryRows";

vi.mock("next-intl/server", async () => {
  const { createTranslator } = await import("next-intl");
  return {
    getTranslations: async ({ locale }: { locale: "ar" | "en" }) =>
      createTranslator({
        locale,
        messages: (await import(`../../../../packages/i18n/src/messages/${locale}.json`)).default,
        namespace: "storefront.home",
      }),
  };
});

// Render the real focusable card synchronously in place of its async server wrapper.
vi.mock("../StoreProductCard", async () => {
  const { ProductCard } = await import("@dar-khadija/ui");
  return {
    StoreProductCard: ({ product }: { product: components["schemas"]["ProductCardView"] }) => (
      <ProductCard name={product.name} price={product.price} href={`/ar/p/${product.slug}`} />
    ),
  };
});

const title = "فساتين السهرة والمناسبات الخاصة";
const products: components["schemas"]["ProductCardView"][] = Array.from({ length: 4 }, (_, id) => ({
  id,
  slug: `dress-${id}`,
  name: `فستان ${id}`,
  categoryName: title,
  price: 900,
  compareAtPrice: null,
  discountPercent: null,
  images: [],
  colors: [],
  moreColors: 0,
  ratingAverage: 0,
  ratingCount: 0,
  badges: [],
  inStock: true,
  hasVariants: false,
  lowStockLeft: null,
  defaultVariantId: null,
}));
const section = {
  type: "CategoryRows" as const,
  title: null,
  subtitle: null,
  imageUrl: null,
  buttonText: null,
  buttonLink: null,
  rows: [{ category: { id: 1, slug: "evening", name: title }, total: 12, products }],
};

it("links the full wrapping title and names See all with its category", async () => {
  render(await CategoryRows({ section, locale: "ar", first: true }));
  const heading = screen.getByRole("heading", { level: 2, name: title });
  expect(heading).toHaveClass("wrap-anywhere");
  expect(heading).not.toHaveClass("truncate");
  expect(screen.getByRole("link", { name: title })).toHaveAttribute("href", "/ar/c/evening");
  expect(screen.getByRole("link", { name: `عرضي الكل ${title}` })).toHaveAttribute(
    "href",
    "/ar/c/evening",
  );
});

it("keeps every card in keyboard order, including those beyond the scroll area", async () => {
  const user = userEvent.setup();
  render(await CategoryRows({ section, locale: "en", first: true }));
  const all = screen.getByRole("link", { name: `See all ${title}` });
  expect(all).toHaveAttribute("href", "/en/c/evening");
  all.focus();
  for (const product of products) {
    await user.tab();
    expect(screen.getByRole("link", { name: product.name })).toHaveFocus();
  }
  expect(screen.getByRole("list")).toHaveClass("snap-x", "snap-mandatory");
  expect(screen.getByRole("list").querySelector("[data-reveal]")).toBeNull();
});

it("grows the See all underline from the inline start instead of switching it on", async () => {
  render(await CategoryRows({ section, locale: "ar", first: true }));
  const all = screen.getByRole("link", { name: `عرضي الكل ${title}` });
  expect(all).not.toHaveClass("hover:underline");
  expect(all.querySelector(".underline-grow")).toHaveTextContent("عرضي الكل");
});
