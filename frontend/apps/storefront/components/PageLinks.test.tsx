import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { PageLinks, pageLinks } from "./PageLinks";

vi.mock("next-intl/server", async () => {
  const { createTranslator } = await import("next-intl");
  return {
    getTranslations: async ({ locale }: { locale: "ar" | "en" }) =>
      createTranslator({
        locale,
        messages: (await import(`../../../packages/i18n/src/messages/${locale}.json`)).default,
        namespace: "storefront.bestSellers",
      }),
  };
});

describe("pageLinks", () => {
  it("lists every page when there are few", () => {
    expect(pageLinks(1, 1)).toEqual([1]);
    expect(pageLinks(3, 5)).toEqual([1, 2, 3, 4, 5]);
  });

  it("keeps the first, the last and the neighbours of the current page, with gaps between", () => {
    expect(pageLinks(1, 20)).toEqual([1, 2, "gap", 20]);
    expect(pageLinks(10, 20)).toEqual([1, "gap", 9, 10, 11, "gap", 20]);
    expect(pageLinks(20, 20)).toEqual([1, "gap", 19, 20]);
  });

  it("does not hide a single page behind a gap", () => {
    expect(pageLinks(4, 20)).toEqual([1, 2, 3, 4, 5, "gap", 20]);
  });
});

async function renderLinks(page: number, last: number, locale: "ar" | "en" = "ar") {
  render(await PageLinks({ locale, page, last, path: `/${locale}/best-sellers` }));
  return screen.getByRole("navigation");
}

describe("PageLinks", () => {
  it("draws nothing for a single page", async () => {
    const { container } = render(
      await PageLinks({ locale: "ar", page: 1, last: 1, path: "/ar/best-sellers" }),
    );
    expect(container).toBeEmptyDOMElement();
  });

  it("links each page, the first one without a query, and marks the current one", async () => {
    const nav = await renderLinks(2, 3);
    expect(nav).toHaveAccessibleName("الصفحات");
    expect(within(nav).getByRole("link", { name: "صفحة ١" })).toHaveAttribute(
      "href",
      "/ar/best-sellers",
    );
    expect(within(nav).getByRole("link", { name: "صفحة ٣" })).toHaveAttribute(
      "href",
      "/ar/best-sellers?page=3",
    );
    expect(within(nav).getByRole("link", { name: "صفحة ٢" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    expect(within(nav).getByRole("link", { name: "الصفحة السابقة" })).toHaveAttribute(
      "href",
      "/ar/best-sellers",
    );
    expect(within(nav).getByRole("link", { name: "الصفحة التالية" })).toHaveAttribute(
      "href",
      "/ar/best-sellers?page=3",
    );
  });

  it("has no previous link on the first page and no next link on the last", async () => {
    const nav = await renderLinks(1, 2, "en");
    expect(within(nav).queryByRole("link", { name: "Previous page" })).toBeNull();
    expect(within(nav).getByRole("link", { name: "Next page" })).toHaveAttribute(
      "href",
      "/en/best-sellers?page=2",
    );
  });
});
