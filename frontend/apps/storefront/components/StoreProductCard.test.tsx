import type { components } from "@dar-khadija/api-client";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import type { ComponentProps } from "react";
import { expect, it } from "vitest";
import ar from "../../../packages/i18n/src/messages/ar.json";
import en from "../../../packages/i18n/src/messages/en.json";
import { StoreProductCard } from "./StoreProductCard";

function show(props: ComponentProps<typeof StoreProductCard>) {
  render(
    <NextIntlClientProvider
      locale={props.locale}
      messages={props.locale === "ar" ? ar : en}
      timeZone="Africa/Cairo"
    >
      <StoreProductCard {...props} />
    </NextIntlClientProvider>,
  );
}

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

it("shows the cover with its preview, the first badge, overflow colours and a localized link", () => {
  show({ product, locale: "ar" });
  expect(screen.getByRole("link", { name: product.name })).toHaveAttribute("href", "/ar/p/evening");
  expect(screen.getByRole("img", { name: "الواجهة" }).style.backgroundImage).toContain("YWJj");
  expect(screen.getByText("فساتين")).toBeVisible();
  expect(screen.getByText(/خصم ٣٣/)).toBeVisible();
  expect(screen.queryByText("جديد")).toBeNull();
  expect(screen.getByText("+٢")).toBeVisible();
  expect(screen.queryByRole("img", { name: /من ٥/ })).toBeNull();
  expect(screen.queryByRole("button")).toBeNull();
});

it("shows the rating starting at three and a single sold out notice", () => {
  show({
    product: {
      ...product,
      name: "Dress",
      images: [],
      inStock: false,
      ratingCount: 3,
      badges: ["SoldOut", "Sale"],
    },
    locale: "en",
  });
  expect(screen.getByRole("link", { name: "Dress" })).toHaveAttribute("href", "/en/p/evening");
  expect(screen.getByRole("img", { name: /4 out of 5 \(3\)/ })).toBeVisible();
  expect(screen.getByText("Sold out")).toBeVisible();
  expect(screen.queryByText(/33%/)).toBeNull();
});

it("uses the product name when the cover has no alt and avoids a zero percent label", () => {
  const images = product.images.map((image) => ({ ...image, alt: null }));
  show({ product: { ...product, images, discountPercent: 0 }, locale: "en" });
  expect(screen.getByRole("img", { name: product.name })).toBeVisible();
  expect(screen.getByText("Sale")).toBeVisible();
});

it("passes five ordered pictures and only makes the cover eager", async () => {
  const images = Array.from({ length: 6 }, (_, index) => ({
    width: 480,
    height: 640,
    lqip: "data:image/webp;base64,YWJj",
    url: `/dress-${index + 1}.webp`,
    alt: `صورة الفستان ${index + 1}`,
  }));
  const sizes = "(min-width: 1024px) 25vw, 45vw";
  show({ product: { ...product, images }, locale: "ar", sizes, eager: true });

  expect(screen.getAllByRole("button")).toHaveLength(5);
  const cover = screen.getByRole("img", { name: "صورة الفستان 1" });
  expect(cover).toHaveAttribute("loading", "eager");
  expect(cover).toHaveAttribute("width", "480");
  expect(cover).toHaveAttribute("height", "640");

  await userEvent.click(screen.getByRole("button", { name: "صورة ٥ من ٥" }));
  const fifth = screen.getByRole<HTMLImageElement>("img", { name: "صورة الفستان 5" });
  expect(new URL(fifth.src).pathname).toBe("/dress-5.webp");
  expect(fifth).toHaveAttribute("loading", "lazy");
  expect(fifth.style.backgroundImage).toContain("YWJj");
});
