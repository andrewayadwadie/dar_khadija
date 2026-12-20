import { render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { CategoryTiles } from "./CategoryTiles";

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

const section = {
  type: "CategoryTiles" as const,
  title: "اختاري القسم",
  subtitle: null,
  imageUrl: null,
  buttonText: null,
  buttonLink: null,
  tiles: [1, 2, 5, 11, 100].map((total, id) => ({
    id,
    slug: `category-${id}`,
    name: `قسم ${id}`,
    total,
    imageUrl: id === 0 ? "https://cdn.test/dress.webp" : null,
  })),
};

it("keeps the saved title and tile order, with a decorative image or hanger and Arabic counts", async () => {
  render(await CategoryTiles({ section, locale: "ar", first: true }));
  expect(screen.getByRole("heading")).toHaveTextContent("اختاري القسم");
  const links = screen.getAllByRole("link");
  expect(links.map((link) => link.getAttribute("href"))).toEqual(
    section.tiles.map((tile) => `/ar/c/${tile.slug}`),
  );
  expect(links[0]?.querySelector("img")).toHaveAttribute("src", "https://cdn.test/dress.webp");
  expect(links[0]?.querySelector("img")).toHaveAttribute("alt", "");
  expect(links[1]?.querySelector("svg")).toHaveAttribute("aria-hidden", "true");
  ["قطعة واحدة", "قطعتان", "٥ قطع", "١١ قطعة", "١٠٠ قطعة"].forEach((count, i) =>
    expect(links[i]).toHaveAccessibleName(`قسم ${i} ${count}`),
  );
});

it("links to English category pages and pluralizes the totals", async () => {
  render(await CategoryTiles({ section, locale: "en", first: true }));
  expect(screen.getByRole("link", { name: "قسم 0 1 piece" })).toHaveAttribute(
    "href",
    "/en/c/category-0",
  );
  expect(screen.getByRole("link", { name: "قسم 1 2 pieces" })).toBeVisible();
});
