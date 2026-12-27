import { LocaleProvider } from "@dar-khadija/ui";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import ar from "../../../../../../../../packages/i18n/src/messages/ar.json";
import en from "../../../../../../../../packages/i18n/src/messages/en.json";
import { fakeShopApi, refusals } from "@/lib/shop/fakeShopApi";
import { ShopProvider } from "@/lib/shop/ShopProvider";
import type { VariantRow } from "@/lib/variants";
import { AddToBag } from "./AddToBag";
import { ProductSelectionProvider } from "./selection";
import { VariantSelector } from "./VariantSelector";

vi.mock("next/navigation", async (original) => ({
  ...(await original<typeof import("next/navigation")>()),
  useRouter: () => ({ push: vi.fn() }),
}));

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
let shop: ReturnType<typeof fakeShopApi>;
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
      <LocaleProvider locale={locale}>
        <NuqsTestingAdapter hasMemory searchParams={search}>
          <QueryClientProvider client={new QueryClient()}>
            <ShopProvider>
              <ProductSelectionProvider productId={7} colors={colors} sizes={sizes} rows={options}>
                <VariantSelector locale={locale} />
                <AddToBag name="Linen dress" price={{ locale, amount: 1295, compareAt: 1650 }} />
              </ProductSelectionProvider>
            </ShopProvider>
          </QueryClientProvider>
        </NuqsTestingAdapter>
      </LocaleProvider>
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
  shop = fakeShopApi();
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

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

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
  show({ search: "?color=2&size=M" });
  scrolledPast();
  await userEvent.click(barButton());
  expect(await screen.findByText("Added to your bag")).toBeInTheDocument();
  expect([...shop.saved.cart]).toEqual([[202, 1]]);
});

it.each([
  [refusals.outOfStock, "We can't add that many right now. Try fewer"],
  [refusals.lineFull, "Your bag can hold up to 10 of each option"],
  [refusals.cartFull, "Your bag is full. Remove an item to add another"],
  ["offline", "Could not add to your bag. Try again"],
] as const)("says once why nothing was added (%o)", async (refusal, message) => {
  shop.refuse("POST /cart/items", refusal);
  show({ search: "?color=2&size=M" });
  scrolledPast();
  await userEvent.click(barButton());
  expect(await screen.findByText(message)).toBeVisible();
  expect(shop.saved.cart.size).toBe(0);
  expect(barButton()).toBeEnabled();
});

it("explains that the bag needs cookies", async () => {
  vi.spyOn(navigator, "cookieEnabled", "get").mockReturnValue(false);
  show({ search: "?color=2&size=M" });
  scrolledPast();
  await userEvent.click(barButton());
  expect(await screen.findByText(/^The bag and favourites need cookies/)).toBeVisible();
  expect(shop.calls).toEqual([]);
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

it("offers Notify me when the main button does, and keeps the keyboard where she pressed", async () => {
  shop = fakeShopApi({ isCustomer: true });
  show({ search: "?color=2&size=M", options: rows.map((row) => ({ ...row, stock: "out" })) });
  scrolledPast();
  expect(await screen.findAllByRole("button", { name: "Notify me" })).toHaveLength(2);
  await userEvent.click(barButton());
  const waiting = await within(bar()).findByText("We’ll tell you on WhatsApp when it’s back");
  expect(waiting).toHaveFocus();
  expect([...shop.saved.alerts]).toEqual([202]);
  await userEvent.click(within(bar()).getByRole("button", { name: "Cancel the alert" }));
  await waitFor(() => expect(barButton()).toHaveAccessibleName("Notify me"));
  expect(barButton()).toHaveFocus();
});
