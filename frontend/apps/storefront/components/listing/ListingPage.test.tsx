import type { components } from "@dar-khadija/api-client";
import { render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ListingPage } from "./ListingPage";
import { ListingSkeleton } from "./ListingSkeleton";
import { SubcategoryChips } from "./SubcategoryChips";

vi.mock("next-intl/server", async () => {
  const { createTranslator } = await import("next-intl");
  return {
    getTranslations: async ({ locale, namespace }: { locale: "ar" | "en"; namespace: string }) =>
      createTranslator({
        locale,
        messages: (await import(`../../../../packages/i18n/src/messages/${locale}.json`)).default,
        namespace: namespace as "storefront",
      }),
  };
});

// Render the real card synchronously in place of its async server wrapper.
vi.mock("../StoreProductCard", async () => {
  const { ProductCard } = await import("@dar-khadija/ui");
  return {
    StoreProductCard: ({ product }: { product: components["schemas"]["ProductCardView"] }) => (
      <ProductCard name={product.name} price={product.price} href={`/ar/p/${product.slug}`} />
    ),
  };
});

beforeEach(() => {
  vi.stubGlobal("matchMedia", () => ({
    matches: false,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
});

const product = (id: number): components["schemas"]["ProductCardView"] => ({
  id,
  slug: `dress-${id}`,
  name: `فستان ${id}`,
  categoryName: "فساتين",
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
});

async function draw(props: Partial<Parameters<typeof ListingPage>[0]> = {}) {
  render(
    await ListingPage({
      locale: "ar",
      breadcrumbs: [
        { label: "الرئيسية", href: "/ar" },
        { label: "فساتين", href: "/ar/c/dresses" },
        { label: "سهرة" },
      ],
      title: "سهرة",
      count: 2,
      products: [product(1), product(2)],
      ...props,
    }),
  );
}

describe("ListingPage", () => {
  it("has one main heading, the breadcrumbs in order and one card per product", async () => {
    await draw({ description: "فساتين للمناسبات" });
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("سهرة");
    const trail = within(screen.getByRole("navigation"));
    expect(trail.getAllByRole("listitem").map((item) => item.textContent)).toEqual([
      "الرئيسية",
      "فساتين",
      "سهرة",
    ]);
    expect(trail.getByRole("link", { name: "فساتين" })).toHaveAttribute("href", "/ar/c/dresses");
    expect(screen.getByText("فساتين للمناسبات")).toBeVisible();
    const grid = screen.getByRole("list", { name: "القطع" });
    expect(within(grid).getAllByRole("article")).toHaveLength(2);
  });

  it.each([
    [1, "قطعة واحدة"],
    [2, "قطعتان"],
    [3, "٣ قطع"],
    [11, "١١ قطعة"],
    [124, "١٢٤ قطعة"],
  ])("counts %i pieces in Arabic with Arabic-Indic digits", async (count, text) => {
    await draw({ count });
    expect(screen.getByText(text)).toBeVisible();
  });

  it.each([
    [1, "1 piece"],
    [24, "24 pieces"],
  ])("counts %i pieces in English", async (count, text) => {
    await draw({
      locale: "en",
      count,
      breadcrumbs: [{ label: "Home", href: "/en" }, { label: "Evening" }],
    });
    expect(screen.getByText(text)).toBeVisible();
  });

  it("draws the toolbar, filter and footer slots only when given", async () => {
    await draw({
      toolbar: <button type="button">ترتيب</button>,
      filters: <button type="button">تصفية</button>,
      footer: <button type="button">عرض المزيد</button>,
    });
    expect(screen.getByRole("button", { name: "ترتيب" })).toBeVisible();
    expect(screen.getByRole("button", { name: "تصفية" })).toBeVisible();
    expect(screen.getByRole("button", { name: "عرض المزيد" })).toBeVisible();
  });

  it("says when there is nothing and links to the new arrivals instead of a grid", async () => {
    await draw({ count: 0, products: [], footer: <button type="button">عرض المزيد</button> });
    expect(screen.queryByRole("list", { name: "القطع" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "عرض المزيد" })).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 2, name: "لا توجد قطع هنا الآن" })).toBeVisible();
    expect(screen.getByRole("link", { name: "تسوّقي الجديد" })).toHaveAttribute("href", "/ar/new");
  });
});

describe("ListingSkeleton", () => {
  it("holds a full page of cards in the grid's columns and says it is loading", async () => {
    render(await ListingSkeleton({ locale: "ar" }));
    const status = screen.getByRole("status");
    expect(status).toHaveAccessibleName("جارٍ تحميل القطع");
    expect(status.querySelectorAll("[data-card]")).toHaveLength(24);
  });
});

describe("SubcategoryChips", () => {
  const children = [
    { id: 7, slug: "evening", name: "سهرة" },
    { id: 3, slug: "casual", name: "كاجوال" },
  ];

  it("marks All as the current page and links each child in order", async () => {
    render(
      await SubcategoryChips({
        locale: "ar",
        category: { slug: "dresses", name: "فساتين" },
        items: children,
      }),
    );
    const nav = screen.getByRole("navigation", { name: "أقسام فساتين" });
    const links = within(nav).getAllByRole("link");
    expect(links.map((link) => [link.textContent, link.getAttribute("href")])).toEqual([
      ["الكل", "/ar/c/dresses"],
      ["سهرة", "/ar/c/evening"],
      ["كاجوال", "/ar/c/casual"],
    ]);
    expect(links[0]).toHaveAttribute("aria-current", "page");
    expect(links[1]).not.toHaveAttribute("aria-current");
  });

  it("draws nothing for a category without children", async () => {
    const { container } = render(
      await SubcategoryChips({
        locale: "ar",
        category: { slug: "evening", name: "سهرة" },
        items: [],
      }),
    );
    expect(container).toBeEmptyDOMElement();
  });
});
