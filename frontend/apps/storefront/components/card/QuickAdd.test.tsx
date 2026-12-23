import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import type { ComponentProps } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import en from "../../../../packages/i18n/src/messages/en.json";
import { fakeShopApi, refusals } from "@/lib/shop/fakeShopApi";
import { ShopProvider, useCartCount } from "@/lib/shop/ShopProvider";
import { QuickAdd } from "./QuickAdd";

const simple: ComponentProps<typeof QuickAdd> = {
  id: 7,
  locale: "en",
  price: 500,
  inStock: true,
  hasVariants: false,
  defaultVariantId: 11,
  href: "/en/p/dress",
};
const available = {
  options: { colors: [], sizes: [] },
  variants: [{ id: 11, colorId: null, sizeId: null, inStock: true }],
};

function show(product = simple) {
  const query = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  function Count() {
    return <output aria-label="Bag count">{useCartCount()}</output>;
  }
  render(
    <NextIntlClientProvider messages={en} locale="en" timeZone="Africa/Cairo">
      <ShopProvider>
        <QueryClientProvider client={query}>
          <QuickAdd {...product} />
          <Count />
        </QueryClientProvider>
      </ShopProvider>
    </NextIntlClientProvider>,
  );
}

beforeEach(() => {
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

/** Her lists on the server, and the product's availability answers in turn. */
function api(availability: unknown[] = [available], cart: Record<number, number> = {}) {
  return fakeShopApi({
    cart,
    other: () => (availability.length > 1 ? availability.shift() : availability[0]),
  });
}

it("asks the server and adds the default variant without opening a picker", async () => {
  const shop = api();
  show();
  await userEvent.click(screen.getByRole("button", { name: "Add to bag" }));
  await waitFor(() => expect(screen.getByLabelText("Bag count")).toHaveTextContent("1"));
  expect(shop.log()).toEqual(["GET /shopper", "POST /cart/items"]);
  expect(shop.calls[1]?.body).toEqual({ variantId: 11, quantity: 1, atLeast: false });
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(document.querySelector("[data-cart-flight]")).toBeNull();
});

it("shows the Notify me link when the product is sold out", () => {
  api();
  show({ ...simple, inStock: false });
  expect(screen.getByRole("link", { name: "Notify me" })).toHaveAttribute("href", "/en/p/dress");
});

it("opens with the available sizes and updates them after a stock change before add", async () => {
  const options = {
    colors: [],
    sizes: [
      { id: 1, code: "S", available: true },
      { id: 2, code: "M", available: false },
    ],
  };
  const variant = { id: 11, colorId: null, sizeId: 1, inStock: true };
  api([
    { options, variants: [variant] },
    {
      options: {
        ...options,
        sizes: options.sizes.map((size) => ({ ...size, available: false })),
      },
      variants: [{ ...variant, inStock: false }],
    },
  ]).refuse("POST /cart/items", refusals.outOfStock);
  show({ ...simple, hasVariants: true, defaultVariantId: null });
  const user = userEvent.setup();
  await user.click(screen.getByRole("button", { name: "Add to bag" }));
  const small = await screen.findByRole("radio", { name: "S" });
  const add = screen.getByRole("button", { name: "Add" });
  expect(add).toBeDisabled();
  expect(screen.getByRole("radio", { name: /M/ })).toBeDisabled();
  await user.click(small);
  expect(add).toBeEnabled();
  await user.click(add);
  expect(await screen.findByText("That option just sold out")).toBeVisible();
  expect(small).toBeDisabled();
  expect(screen.getByLabelText("Bag count")).toHaveTextContent("0");
});

it("counts what is in the bag and explains a refused line without a stock number", async () => {
  api([available], { 11: 1 }).refuse("POST /cart/items", refusals.outOfStock);
  show();
  await waitFor(() => expect(screen.getByLabelText("Bag count")).toHaveTextContent("1"));
  await userEvent.click(screen.getByRole("button", { name: "Add to bag" }));
  expect(
    await screen.findByText("Your bag already has the most of this option we can add"),
  ).toBeVisible();
  expect(screen.getByLabelText("Bag count")).toHaveTextContent("1");
});

it.each([
  [refusals.lineFull, "Your bag already has the most of this option we can add"],
  [refusals.cartFull, "Your bag is full. Remove an item to add another"],
  [refusals.gone, "That option just sold out"],
  ["offline", "Could not check availability. Try again"],
] as const)("leaves the bag as it was and says why (%o)", async (refusal, message) => {
  const gone = { ...available, variants: [{ ...available.variants[0], inStock: false }] };
  api([gone]).refuse("POST /cart/items", refusal);
  show();
  await userEvent.click(screen.getByRole("button", { name: "Add to bag" }));
  expect(await screen.findByText(message)).toBeVisible();
  expect(screen.getByLabelText("Bag count")).toHaveTextContent("0");
});

it("explains that the bag needs cookies and sends nothing", async () => {
  vi.spyOn(navigator, "cookieEnabled", "get").mockReturnValue(false);
  const shop = api();
  show();
  await userEvent.click(screen.getByRole("button", { name: "Add to bag" }));
  expect(await screen.findByText(/^The bag and favourites need cookies/)).toBeVisible();
  expect(screen.getByLabelText("Bag count")).toHaveTextContent("0");
  expect(shop.calls).toEqual([]);
});

it("uses an always visible icon button on touch devices", () => {
  vi.stubGlobal("matchMedia", () => ({
    matches: true,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
  api();
  show();
  expect(screen.getByRole("button", { name: "Add to bag" })).toHaveClass("size-9");
});
