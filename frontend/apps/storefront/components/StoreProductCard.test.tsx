import type { components } from "@dar-khadija/api-client";
import { render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { StoreProductCard } from "./StoreProductCard";

vi.mock("next-intl/server", async () => {
  const { createTranslator } = await import("next-intl");
  return {
    getTranslations: async ({ locale }: { locale: "ar" | "en" }) =>
      createTranslator({
        locale,
        messages: (await import(`../../../packages/i18n/src/messages/${locale}.json`)).default,
        namespace: "storefront.badges",
      }),
  };
});

const product: components["schemas"]["ProductCardView"] = {
  id: 1,
  name: "فستان سهرة",
  categoryName: "فساتين",
  slug: "evening",
  price: 100,
  compareAtPrice: 150,
  discountPercent: 33,
  badges: ["Sale", "New"],
  images: [
    {
      url: "https://cdn.test/dress.webp",
      width: 480,
      height: 640,
      lqip: "data:image/webp;base64,YWJj",
      alt: "الواجهة",
    },
  ],
  colors: ["أبيض", "أحمر", "وردي", "بيج"].map((name) => ({ name, hex: "red" })),
  moreColors: 2,
  ratingAverage: 4,
  ratingCount: 2,
  inStock: true,
  hasVariants: true,
  defaultVariantId: null,
};

it("shows the cover with its preview, the first badge, overflow colours and a localized link", async () => {
  render(await StoreProductCard({ product, locale: "ar" }));
  expect(screen.getByRole("link", { name: product.name })).toHaveAttribute("href", "/ar/p/evening");
  expect(screen.getByRole("img", { name: "الواجهة" }).style.backgroundImage).toContain("YWJj");
  expect(screen.getByText("فساتين")).toBeVisible();
  expect(screen.getByText(/خصم ٣٣/)).toBeVisible();
  expect(screen.queryByText("جديد")).toBeNull();
  expect(screen.getByText("+٢")).toBeVisible();
  expect(screen.queryByRole("img", { name: /من ٥/ })).toBeNull();
  expect(screen.queryByRole("button")).toBeNull();
});

it("shows the rating starting at three and a single sold out notice", async () => {
  render(
    await StoreProductCard({
      product: {
        ...product,
        name: "Dress",
        images: [],
        inStock: false,
        ratingCount: 3,
        badges: ["SoldOut", "Sale"],
      },
      locale: "en",
    }),
  );
  expect(screen.getByRole("link", { name: "Dress" })).toHaveAttribute("href", "/en/p/evening");
  expect(screen.getByRole("img", { name: /4 out of 5 \(3\)/ })).toBeVisible();
  expect(screen.getByText("Sold out")).toBeVisible();
  expect(screen.queryByText(/33%/)).toBeNull();
});

it("uses the product name when the cover has no alt and avoids a zero percent label", async () => {
  const images = product.images.map((image) => ({ ...image, alt: null }));
  render(
    await StoreProductCard({ product: { ...product, images, discountPercent: 0 }, locale: "en" }),
  );
  expect(screen.getByRole("img", { name: product.name })).toBeVisible();
  expect(screen.getByText("Sale")).toBeVisible();
});
