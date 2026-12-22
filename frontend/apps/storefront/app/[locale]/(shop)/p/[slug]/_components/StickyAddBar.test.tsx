import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import ar from "../../../../../../../../packages/i18n/src/messages/ar.json";
import en from "../../../../../../../../packages/i18n/src/messages/en.json";
import { ShopProvider } from "@/lib/shop/ShopProvider";
import type { VariantRow } from "@/lib/variants";
import { AddToBag } from "./AddToBag";
import { ProductSelectionProvider } from "./selection";
import { VariantSelector } from "./VariantSelector";

const ROSE = 2;
const BLACK = 1;
const S = 10;
const M = 11;
const colors = [
  { id: ROSE, name: "Rose", hex: "pink" },
  { id: BLACK, name: "Black", hex: "black" },
];
const sizes = [
  { id: S, code: "S" },
  { id: M, code: "M" },
];
const rows: VariantRow[] = [
  { id: 201, colorId: ROSE, sizeId: S, stock: "inStock" },
  { id: 202, colorId: ROSE, sizeId: M, stock: "inStock" },
  { id: 101, colorId: BLACK, sizeId: S, stock: "inStock" },
];

type Entry = Pick<IntersectionObserverEntry, "isIntersecting"> & {
  boundingClientRect: Pick<DOMRect, "top" | "bottom">;
};
let report: ((entry: Entry) => void) | undefined;
let watched: Element | undefined;
let options: IntersectionObserverInit | undefined;

class FakeIntersectionObserver {
  constructor(callback: (entries: Entry[]) => void, init?: IntersectionObserverInit) {
    report = (entry) => callback([entry]);
    options = init;
  }
  observe(element: Element) {
    watched = element;
  }
  unobserve() {}
  disconnect() {}
  takeRecords() {
    return [];
  }
}

/**
 * The main button scrolled up past the top of the screen, back into view, or still further down. The
 * root reaches far below the screen, so a button she has not reached yet still intersects it.
 */
const scrolledPast = () =>
  act(() => report?.({ isIntersecting: false, boundingClientRect: { top: -120, bottom: -66 } }));
const backInView = () =>
  act(() => report?.({ isIntersecting: true, boundingClientRect: { top: 300, bottom: 354 } }));
const notReachedYet = () =>
  act(() => report?.({ isIntersecting: true, boundingClientRect: { top: 900, bottom: 954 } }));

function show({
  search = "",
  locale = "en",
  options = rows,
}: { search?: string; locale?: "ar" | "en"; options?: VariantRow[] } = {}) {
  render(
    <NextIntlClientProvider
      messages={locale === "ar" ? ar : en}
      locale={locale}
      timeZone="Africa/Cairo"
    >
      <NuqsTestingAdapter hasMemory searchParams={search}>
        <ShopProvider>
          <ProductSelectionProvider productId={7} colors={colors} sizes={sizes} rows={options}>
            <VariantSelector locale={locale} />
            <AddToBag price={{ locale, amount: 1295, compareAt: 1650 }} />
          </ProductSelectionProvider>
        </ShopProvider>
      </NuqsTestingAdapter>
    </NextIntlClientProvider>,
  );
}

/** Found by its label even while closed, when it is hidden from the accessibility tree. */
const bar = (name = "Quick add to bag") => {
  const found = document.querySelector<HTMLElement>(`section[aria-label="${name}"]`);
  if (!found) throw new Error(`No bar named ${name}`);
  return found;
};
const barButton = (name = "Quick add to bag") => within(bar(name)).getByRole("button");

beforeEach(() => {
  localStorage.clear();
  report = undefined;
  watched = undefined;
  options = undefined;
  vi.stubGlobal("IntersectionObserver", FakeIntersectionObserver);
  vi.stubGlobal("matchMedia", (media: string) => ({
    matches: media.includes("reduced-motion"),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
});

afterEach(() => vi.unstubAllGlobals());

it("slides up once the main button scrolls past and hides when it comes back", () => {
  show({ search: "?color=2&size=M" });
  const main = screen.getByRole("button", { name: "Add to bag" });
  expect(watched).toContainElement(main);
  // Reaching far below the screen, so a jump from below to above the screen still crosses an edge.
  expect(options?.rootMargin).toMatch(/^-\d+px 0px \d{5,}px 0px$/);
  expect(bar()).toHaveAttribute("inert");

  notReachedYet();
  expect(bar()).toHaveAttribute("inert");

  scrolledPast();
  expect(screen.getByRole("region", { name: "Quick add to bag" })).toBe(bar());
  expect(bar()).not.toHaveAttribute("inert");
  expect(bar()).toHaveClass("translate-y-0");
  expect(bar()).toHaveTextContent(/1,295/);
  expect(bar()).toHaveTextContent(/1,650/);
  expect(barButton()).toHaveAccessibleName("Add to bag");

  backInView();
  expect(bar()).toHaveAttribute("inert");
  expect(bar()).toHaveClass("motion-safe:translate-y-[calc(100%+1px)]");
});

it("is kept to phones: hidden from the medium breakpoint up", () => {
  show();
  scrolledPast();
  expect(bar()).toHaveClass("md:hidden");
});

it("shows the price and the button in Arabic", () => {
  show({ locale: "ar", search: "?color=2&size=M" });
  scrolledPast();
  const arabic = bar("إضافة سريعة إلى الحقيبة");
  expect(within(arabic).getByRole("button")).toHaveAccessibleName("أضيفي إلى الحقيبة");
  expect(within(arabic).getByText(/١٬٢٩٥/)).toBeVisible();
});

it("adds the chosen variant through the same action as the main button", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response(null, { status: 204 })),
  );
  show({ search: "?color=2&size=M" });
  scrolledPast();
  await userEvent.click(barButton());
  expect(await screen.findByText("Added to your bag")).toBeInTheDocument();
  expect(JSON.parse(localStorage.getItem("dk-shop") ?? "{}").cart).toEqual({ 202: 1 });
});

it("scrolls to the size picker and highlights it when no size is chosen", async () => {
  const scrollIntoView = vi.fn();
  Element.prototype.scrollIntoView = scrollIntoView;
  show({ search: "?color=2" });
  scrolledPast();
  await userEvent.click(barButton());
  const alert = screen.getByRole("alert");
  expect(alert).toHaveTextContent("Choose a size");
  expect(alert.closest("[data-asked]")).toHaveClass("ring-danger");
  expect(scrollIntoView).toHaveBeenCalledWith(expect.objectContaining({ block: "center" }));
  expect(screen.getByRole("radio", { name: "S" })).toHaveFocus();
});

it("is disabled and says sold out when the main button does", () => {
  show({ options: rows.map((row) => ({ ...row, stock: "out" })) });
  scrolledPast();
  const both = screen.getAllByRole("button", { name: "Sold out" });
  expect(both).toHaveLength(2);
  for (const button of both) expect(button).toBeDisabled();
  expect(bar()).toContainElement(barButton());
});
