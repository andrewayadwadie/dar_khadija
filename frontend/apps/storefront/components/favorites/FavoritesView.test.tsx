import type { components } from "@dar-khadija/api-client";
import { LocaleProvider } from "@dar-khadija/ui";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import en from "../../../../packages/i18n/src/messages/en.json";
import { fakeShopApi, refusals } from "@/lib/shop/fakeShopApi";
import { ShopProvider, useCartCount, useFavouriteCount } from "@/lib/shop/ShopProvider";
import { FavoritesView } from "./FavoritesView";

type Product = components["schemas"]["ProductCardView"];

// jsdom does not implement the Web Animations used by the heart's spring.
vi.mock("@dar-khadija/motion", async (original) => ({
  ...(await original<typeof import("@dar-khadija/motion")>()),
  animate: () => ({ stop() {} }),
}));

const product = (id: number, props: Partial<Product> = {}): Product => ({
  id,
  slug: `piece-${id}`,
  name: `Piece ${id}`,
  categoryName: "Dresses",
  price: 100,
  compareAtPrice: null,
  discountPercent: null,
  images: [],
  colors: [],
  moreColors: 0,
  ratingAverage: 0,
  ratingCount: 0,
  badges: [],
  lowStockLeft: null,
  inStock: true,
  hasVariants: false,
  defaultVariantId: id + 100,
  ...props,
});

function reply(
  api: ReturnType<typeof fakeShopApi>,
  items: Product[],
  { total = items.length, page = 1, pageSize = 24 } = {},
) {
  api.answer("GET /favorites", { items, total, page, pageSize });
}

function Counts() {
  return (
    <>
      <output aria-label="Favourites count">{useFavouriteCount()}</output>
      <output aria-label="Bag count">{useCartCount()}</output>
    </>
  );
}

function show() {
  const query = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <NextIntlClientProvider messages={en} locale="en" timeZone="Africa/Cairo">
      <LocaleProvider locale="en">
        <QueryClientProvider client={query}>
          <ShopProvider>
            <Counts />
            <FavoritesView locale="en" />
          </ShopProvider>
        </QueryClientProvider>
      </LocaleProvider>
    </NextIntlClientProvider>,
  );
  return userEvent.setup();
}

const link = (id: number) => screen.getByRole("link", { name: `Piece ${id}` });
const card = (id: number) => {
  const item = link(id).closest("article");
  if (!item) throw new Error(`No card for piece ${id}`);
  return within(item);
};

beforeEach(() => {
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
});

afterEach(() => {
  localStorage.clear();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it("shows the loading status, then sends an empty list to the new pieces", async () => {
  const api = fakeShopApi();
  const release = api.hold("GET /favorites");
  reply(api, []);
  show();
  expect(screen.getByText("Loading your favourites")).toBeInTheDocument();
  release();
  expect(await screen.findByRole("heading", { name: "Your favourites are empty" })).toBeVisible();
  expect(screen.getByRole("link", { name: "See what's new" })).toHaveAttribute("href", "/en/new");
});

it("loads the first page after taking over the old browser favourites", async () => {
  const api = fakeShopApi();
  localStorage.setItem("dk-shop", JSON.stringify({ version: 1, favourites: [1], cart: {} }));
  const imported = api.hold("POST /shopper/import");
  reply(api, [product(1)]);
  show();

  await waitFor(() => expect(api.log()).toContain("POST /shopper/import"));
  expect(api.log()).not.toContain("GET /favorites");
  imported();
  expect(await screen.findByRole("link", { name: "Piece 1" })).toBeVisible();
  expect(screen.getByLabelText("Favourites count")).toHaveTextContent("1");
});

it("offers a retry when the list could not be read", async () => {
  const api = fakeShopApi({ favourites: [1] });
  api.refuse("GET /favorites", refusals.down);
  reply(api, [product(1)]);
  const user = show();
  expect(await screen.findByRole("alert")).toHaveTextContent("Could not load your favourites");
  await user.click(screen.getByRole("button", { name: "Try again" }));
  expect(await screen.findByRole("link", { name: "Piece 1" })).toBeVisible();
});

it("appends and focuses the next page without repeating cards", async () => {
  const api = fakeShopApi({ favourites: [3, 2, 1] });
  reply(api, [product(3), product(2)], { total: 3, pageSize: 2 });
  reply(api, [product(1)], { total: 3, page: 2, pageSize: 2 });
  const user = show();
  await user.click(await screen.findByRole("button", { name: "Load more" }));
  await waitFor(() => expect(link(1)).toHaveFocus());
  expect(
    screen.getAllByRole("article").map((each) => each.querySelector("h2")?.textContent),
  ).toEqual(["Piece 3", "Piece 2", "Piece 1"]);
  expect(screen.queryByRole("button", { name: "Load more" })).toBeNull();
});

it("un-hearts a card, then focuses the next card or the empty-state link", async () => {
  const api = fakeShopApi({ favourites: [2, 1] });
  reply(api, [product(2), product(1)]);
  reply(api, [product(1)]);
  reply(api, []);
  const user = show();
  await screen.findByRole("link", { name: "Piece 2" });
  await user.click(card(2).getByRole("button", { name: "Remove Piece 2 from favourites" }));

  await waitFor(() => expect(link(1)).toHaveFocus());
  expect(screen.queryByRole("link", { name: "Piece 2" })).toBeNull();
  expect(screen.getByLabelText("Favourites count")).toHaveTextContent("1");
  expect(screen.getByText("Removed Piece 2 from your favourites")).toBeInTheDocument();

  await user.click(card(1).getByRole("button", { name: "Remove Piece 1 from favourites" }));
  const browse = await screen.findByRole("link", { name: "See what's new" });
  await waitFor(() => expect(browse).toHaveFocus());
});

it("waits for a successful add before removing a favourite and offers Notify me for sold-out cards", async () => {
  const api = fakeShopApi({ favourites: [2, 1] });
  const soldOut = product(1, { inStock: false, defaultVariantId: null });
  reply(api, [product(2), soldOut]);
  reply(api, [soldOut]);
  api.refuse("POST /cart/items", refusals.cartFull);
  const user = show();
  await screen.findByRole("link", { name: "Piece 2" });
  const move = card(2).getByRole("button", { name: "Move to bag" });
  await user.click(move);
  expect(await screen.findByText(/bag is full/i)).toBeVisible();
  expect(api.saved.favourites).toEqual([2, 1]);
  expect(link(2)).toBeVisible();

  const release = api.hold("POST /cart/items");
  await user.click(move);
  expect(api.saved.favourites).toEqual([2, 1]);
  release();
  await waitFor(() => expect(api.saved.favourites).toEqual([1]));
  await waitFor(() => expect(link(1)).toHaveFocus());
  expect(screen.getByLabelText("Bag count")).toHaveTextContent("1");
  expect(card(1).getByRole("link", { name: "Notify me" })).toHaveAttribute("href", "/en/p/piece-1");
});

it("keeps the card when removing it fails after an add and prevents adding it twice", async () => {
  const api = fakeShopApi({ favourites: [1] });
  reply(api, [product(1)]);
  reply(api, []);
  api.refuse("DELETE /favorites/1", refusals.down);
  const user = show();
  await screen.findByRole("link", { name: "Piece 1" });
  await user.click(card(1).getByRole("button", { name: "Move to bag" }));

  expect(await screen.findByText(/could not save your favourites/i)).toBeVisible();
  expect(screen.getByLabelText("Bag count")).toHaveTextContent("1");
  expect(api.saved.favourites).toEqual([1]);
  expect(card(1).getByRole("button", { name: "Added to bag" })).toBeDisabled();

  await user.click(card(1).getByRole("button", { name: "Remove Piece 1 from favourites" }));
  expect(await screen.findByRole("heading", { name: "Your favourites are empty" })).toBeVisible();
});
