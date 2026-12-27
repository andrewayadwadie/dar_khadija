import { LocaleProvider } from "@dar-khadija/ui";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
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

const push = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", async (original) => ({
  ...(await original<typeof import("next/navigation")>()),
  useRouter: () => ({ push }),
}));

const sizes = [
  { id: 10, code: "S" },
  { id: 11, code: "M" },
];
const rows: VariantRow[] = [
  { id: 201, colorId: null, sizeId: 10, stock: "inStock" },
  { id: 202, colorId: null, sizeId: 11, stock: "out" },
];

let shop: ReturnType<typeof fakeShopApi>;
beforeEach(() => {
  shop = fakeShopApi();
  push.mockReset();
  vi.stubGlobal("matchMedia", (media: string) => ({
    matches: media.includes("reduced-motion"),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
});
afterEach(() => vi.unstubAllGlobals());

function show({ search = "?size=S", locale = "en" as "ar" | "en", options = rows } = {}) {
  render(
    <NextIntlClientProvider messages={{ ar, en }[locale]} locale={locale} timeZone="Africa/Cairo">
      <LocaleProvider locale={locale}>
        <NuqsTestingAdapter hasMemory searchParams={search}>
          <QueryClientProvider client={new QueryClient()}>
            <ShopProvider>
              <ProductSelectionProvider productId={7} colors={[]} sizes={sizes} rows={options}>
                <AddToBag name="Linen dress" />
              </ProductSelectionProvider>
            </ShopProvider>
          </QueryClientProvider>
        </NuqsTestingAdapter>
      </LocaleProvider>
    </NextIntlClientProvider>,
  );
}
const buyNow = () => screen.getByRole("button", { name: "Buy now" });
const adds = () => shop.calls.filter(({ path }) => path === "/cart/items").map(({ body }) => body);

it("puts the piece in the bag and opens the checkout", async () => {
  show();
  await userEvent.click(buyNow());
  await waitFor(() => expect(push).toHaveBeenCalledExactlyOnceWith("/en/checkout"));
  expect(adds()).toEqual([{ variantId: 201, quantity: 1, atLeast: true }]);
});

it("adds no second piece when she comes back and presses again", async () => {
  show();
  await userEvent.click(buyNow());
  await waitFor(() => expect(push).toHaveBeenCalledOnce());
  await userEvent.click(buyNow());
  await waitFor(() => expect(push).toHaveBeenCalledTimes(2));
  expect(shop.saved.cart.get(201)).toBe(1);
});

it("leaves Add to bag as it was: one more piece, and she stays", async () => {
  show();
  await userEvent.click(screen.getByRole("button", { name: "Add to bag" }));
  expect(await screen.findByText("Added to your bag")).toBeInTheDocument();
  expect(adds()).toEqual([{ variantId: 201, quantity: 1, atLeast: false }]);
  expect(push).not.toHaveBeenCalled();
});

it("asks for a missing size and stays", async () => {
  show({ search: "" });
  await userEvent.click(buyNow());
  await new Promise((resolve) => setTimeout(resolve, 20));
  expect(adds()).toEqual([]);
  expect(push).not.toHaveBeenCalled();
});

it.each([
  [refusals.outOfStock, "We can't add that many right now. Try fewer"],
  [refusals.lineFull, "Your bag can hold up to 10 of each option"],
  [refusals.cartFull, "Your bag is full. Remove an item to add another"],
  [refusals.gone, "This product is no longer available"],
  ["offline", "Could not add to your bag. Try again"],
] as const)("says why it was not added, and stays: %o", async (refusal, text) => {
  shop.refuse("POST /cart/items", refusal);
  show();
  await userEvent.click(buyNow());
  expect(await screen.findByText(text)).toBeVisible();
  expect(push).not.toHaveBeenCalled();
});

it("goes away when the piece is sold out", () => {
  show({ options: rows.map((row) => ({ ...row, stock: "out" as const })) });
  expect(screen.queryByRole("button", { name: "Buy now" })).toBeNull();
});

it("is off, like Add to bag, for a product without anything to choose from", () => {
  show({ options: [] });
  expect(buyNow()).toBeDisabled();
  expect(screen.getByRole("button", { name: "Sold out" })).toBeDisabled();
});

it("is not the page's primary button", () => {
  show({ locale: "ar" });
  expect(screen.getByRole("button", { name: "اشتري الآن" })).not.toHaveClass("bg-primary");
  expect(screen.getByRole("button", { name: "أضيفي إلى الحقيبة" })).toHaveClass("bg-primary");
});
