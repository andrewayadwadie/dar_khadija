import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import { NuqsTestingAdapter, type UrlUpdateEvent } from "nuqs/adapters/testing";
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

const BLACK = 1;
const ROSE = 2;
const WHITE = 3;
const S = 10;
const M = 11;
const L = 12;
const colors = [
  { id: BLACK, name: "Black", hex: "black" },
  { id: ROSE, name: "Rose", hex: "pink" },
  { id: WHITE, name: "White", hex: "white" },
];
const sizes = [
  { id: S, code: "S" },
  { id: M, code: "M" },
  { id: L, code: "L" },
];
// Black: S and M sold out, L low with 3 (threshold 5). Rose: every size, plenty. White: sold out.
const rows: VariantRow[] = [
  { id: 101, colorId: BLACK, sizeId: S, stock: "out" },
  { id: 102, colorId: BLACK, sizeId: M, stock: "out" },
  { id: 103, colorId: BLACK, sizeId: L, stock: "low", lowStockCount: 3 },
  { id: 201, colorId: ROSE, sizeId: S, stock: "inStock" },
  { id: 202, colorId: ROSE, sizeId: M, stock: "inStock" },
  { id: 203, colorId: ROSE, sizeId: L, stock: "inStock" },
  { id: 301, colorId: WHITE, sizeId: S, stock: "out" },
];

interface Setup {
  search?: string;
  locale?: "ar" | "en";
  options?: { colors: typeof colors; sizes: typeof sizes; rows: VariantRow[] };
}

function show({ search = "", locale = "en", options = { colors, sizes, rows } }: Setup = {}) {
  const updates: UrlUpdateEvent[] = [];
  render(
    <NextIntlClientProvider
      messages={locale === "ar" ? ar : en}
      locale={locale}
      timeZone="Africa/Cairo"
    >
      <NuqsTestingAdapter
        hasMemory
        searchParams={search}
        onUrlUpdate={(event) => updates.push(event)}
      >
        <QueryClientProvider client={new QueryClient()}>
          <ShopProvider>
            <ProductSelectionProvider productId={7} {...options}>
              <VariantSelector locale={locale} />
              <AddToBag name="Linen dress" />
            </ProductSelectionProvider>
          </ShopProvider>
        </QueryClientProvider>
      </NuqsTestingAdapter>
    </NextIntlClientProvider>,
  );
  return updates;
}

const increase = () =>
  within(screen.getByRole("group", { name: "Quantity" }))
    .getAllByRole("button")
    .at(-1) as HTMLElement;
const quantity = () => within(screen.getByRole("group", { name: "Quantity" })).getByRole("status");

let shop: ReturnType<typeof fakeShopApi>;
beforeEach(() => {
  shop = fakeShopApi();
  vi.stubGlobal("matchMedia", (media: string) => ({
    matches: media.includes("reduced-motion"),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
});

afterEach(() => vi.unstubAllGlobals());

it("strikes sizes sold out in the chosen colour through and names them, and lets her choose them", async () => {
  show();
  await userEvent.click(screen.getByRole("radio", { name: "Black" }));
  const medium = screen.getByRole("radio", { name: "M, sold out" });
  expect(medium).toBeEnabled();
  expect(medium).toBeVisible();
  expect(medium.nextElementSibling).toHaveClass("border-dashed", "line-through");
  expect(screen.getByRole("radio", { name: "L" })).toBeEnabled();

  await userEvent.click(screen.getByRole("radio", { name: "Rose" }));
  expect(screen.getByRole("radio", { name: "M" })).toBeEnabled();
});

it("strikes a fully sold-out colour through, and disables only the sizes it is not made in", async () => {
  show();
  const white = screen.getByRole("radio", { name: "White, sold out" });
  expect(white.parentElement?.querySelector("span[aria-hidden]")).toBeInTheDocument();
  await userEvent.click(white);
  expect(white).toBeChecked();
  expect(screen.getByRole("radio", { name: "S, sold out" })).toBeEnabled();
  expect(screen.getByRole("radio", { name: "M, unavailable in this colour" })).toBeDisabled();
});

it("asks for a size and moves focus there when Add is pressed without one", async () => {
  show({ search: "?color=2" });
  await userEvent.click(screen.getByRole("button", { name: "Add to bag" }));
  expect(screen.getByRole("alert")).toHaveTextContent("Choose a size");
  expect(screen.getByRole("radio", { name: "S" })).toHaveFocus();
  expect(screen.getByRole("alert").closest("[data-asked]")).toHaveClass("ring-danger");

  await userEvent.click(screen.getByRole("radio", { name: "L" }));
  expect(screen.queryByRole("alert")).toBeNull();
});

it("moves focus to a size that can be sold, past the sold-out ones", async () => {
  show({ search: "?color=1" });
  await userEvent.click(screen.getByRole("button", { name: "Add to bag" }));
  expect(screen.getByRole("radio", { name: "L" })).toHaveFocus();
});

it("asks for the colour first, in Arabic", async () => {
  show({ locale: "ar" });
  await userEvent.click(screen.getByRole("button", { name: "أضيفي إلى الحقيبة" }));
  expect(screen.getByRole("alert")).toHaveTextContent("اختاري اللون");
  expect(screen.getByRole("radio", { name: "Black" })).toHaveFocus();
});

it("stops the stepper at 3 for a low variant with 3 and at 10 for one that is not low", async () => {
  const user = userEvent.setup();
  show({ search: "?color=1&size=L" });
  for (let i = 0; i < 5; i++)
    if (!increase().hasAttribute("disabled")) await user.click(increase());
  expect(quantity()).toHaveTextContent("3");
  expect(increase()).toBeDisabled();

  await user.click(screen.getByRole("radio", { name: "Rose" }));
  await waitFor(() => expect(increase()).toBeEnabled());
  for (let i = 0; i < 12; i++)
    if (!increase().hasAttribute("disabled")) await user.click(increase());
  expect(quantity()).toHaveTextContent("10");
  expect(increase()).toBeDisabled();
});

it("hides both pickers when there is one colour and one size", () => {
  show({
    options: {
      colors: colors.filter((color) => color.id === ROSE),
      sizes: sizes.filter((size) => size.id === M),
      rows: [{ id: 202, colorId: ROSE, sizeId: M, stock: "inStock" }],
    },
  });
  expect(screen.queryByRole("radio")).toBeNull();
  expect(screen.getByRole("group", { name: "Quantity" })).toBeVisible();
});

it("reads the choice from ?color=&size= and writes it back", async () => {
  const updates = show({ search: "?color=2&size=l" });
  expect(screen.getByRole("radio", { name: "Rose" })).toBeChecked();
  expect(screen.getByRole("radio", { name: "L" })).toBeChecked();

  await userEvent.click(screen.getByRole("radio", { name: "S" }));
  await waitFor(() => expect(updates.at(-1)?.queryString).toBe("?color=2&size=S"));
  expect(updates.at(-1)?.options).toMatchObject({ shallow: true, history: "replace" });

  await userEvent.click(screen.getByRole("radio", { name: "Black" }));
  await waitFor(() => expect(updates.at(-1)?.queryString).toBe("?color=1&size=S"));

  // White is not made in L.
  await userEvent.click(screen.getByRole("radio", { name: "L" }));
  await userEvent.click(screen.getByRole("radio", { name: "White, sold out" }));
  await waitFor(() => expect(updates.at(-1)?.queryString).toBe("?color=3"));
});

it("ignores values the product does not offer", () => {
  show({ search: "?color=99&size=XXL" });
  expect(
    screen.getAllByRole("radio").filter((radio) => (radio as HTMLInputElement).checked),
  ).toEqual([]);
});

it("adds the chosen variant and quantity", async () => {
  const user = userEvent.setup();
  show({ search: "?color=2&size=L" });
  await user.click(increase());
  await user.click(screen.getByRole("button", { name: "Add to bag" }));
  expect(await screen.findByText("Added to your bag")).toBeInTheDocument();
  expect([...shop.saved.cart]).toEqual([[203, 2]]);
});

it("explains a refused line without a stock number and leaves the bag as it was", async () => {
  shop.saved.cart.set(203, 4);
  shop.refuse("POST /cart/items", refusals.outOfStock);
  const user = userEvent.setup();
  show({ search: "?color=2&size=L" });
  for (let i = 0; i < 2; i++) await user.click(increase());
  await user.click(screen.getByRole("button", { name: "Add to bag" }));
  expect(await screen.findByText("We can't add that many right now. Try fewer")).toBeVisible();
  expect(shop.calls.at(-1)?.body).toEqual({ variantId: 203, quantity: 3, atLeast: false });
  expect([...shop.saved.cart]).toEqual([[203, 4]]);
});
