import { LocaleProvider } from "@dar-khadija/ui";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import ar from "../../../../packages/i18n/src/messages/ar.json";
import en from "../../../../packages/i18n/src/messages/en.json";
import { fakeLine, fakeShopApi, refusals } from "@/lib/shop/fakeShopApi";
import { ShopProvider, useCartCount } from "@/lib/shop/ShopProvider";
import { CartView } from "./CartView";

let api: ReturnType<typeof fakeShopApi>;

function show(locale: "ar" | "en" = "en") {
  const query = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  function Count() {
    return <output aria-label="Bag count">{useCartCount()}</output>;
  }
  render(
    <NextIntlClientProvider
      messages={locale === "ar" ? ar : en}
      locale={locale}
      timeZone="Africa/Cairo"
    >
      <LocaleProvider locale={locale}>
        <QueryClientProvider client={query}>
          <ShopProvider>
            <CartView locale={locale} layout="page" />
            <Count />
          </ShopProvider>
        </QueryClientProvider>
      </LocaleProvider>
    </NextIntlClientProvider>,
  );
  return userEvent.setup();
}

const row = (name: string) => {
  const found = screen.getByRole("heading", { level: 3, name }).closest("li");
  if (!found) throw new Error(`No line ${name}`);
  return found;
};
const quantity = (name: string) => within(row(name)).getByRole("status");
const more = (name: string) => within(row(name)).getByRole("button", { name: "Increase" });
const removeButton = (name: string) =>
  within(row(name)).getByRole("button", { name: `Remove ${name}` });

beforeEach(() => {
  api = fakeShopApi({ cart: { 1: 1, 2: 2 } });
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it("says it is loading, then lists the lines and the subtotal without a total or a button", async () => {
  const release = api.hold("GET /cart");
  show();
  expect(screen.getByText("Loading your bag")).toBeInTheDocument();
  release();
  await screen.findByRole("heading", { name: "Piece 2" });
  expect(screen.queryByText("Loading your bag")).toBeNull();
  expect(screen.getByRole("link", { name: "Piece 2" })).toHaveAttribute("href", "/en/p/piece-2");
  expect(quantity("Piece 2")).toHaveTextContent("2");
  expect(screen.getAllByRole("definition").map((value) => value.textContent)).toEqual(["300 EGP"]);
  expect(screen.queryByRole("button", { name: /checkout/i })).toBeNull();
});

it("shows the colour and size, and Arabic digits and words", async () => {
  api.answer("GET /cart", {
    lines: [fakeLine(7, 2, { name: "فستان ميدي", color: "وردي", size: "M", unitPrice: 1200 })],
    itemsCount: 2,
    subtotal: 2400,
  });
  show("ar");
  expect(await screen.findByText("وردي، M")).toBeVisible();
  expect(screen.getAllByText("٢٬٤٠٠ ج.م")).toHaveLength(2);
  expect(screen.getByText("المجموع الفرعي")).toBeVisible();
});

it("leads to the new pieces when the bag is empty", async () => {
  api.saved.cart.clear();
  show();
  expect(await screen.findByRole("heading", { name: "Your bag is empty" })).toBeVisible();
  expect(screen.getByRole("link", { name: "See what's new" })).toHaveAttribute("href", "/en/new");
});

it("offers a retry when the bag cannot be loaded", async () => {
  api.refuse("GET /cart", refusals.down);
  const user = show();
  expect(await screen.findByRole("alert")).toHaveTextContent("Could not load your bag");
  await user.click(screen.getByRole("button", { name: "Try again" }));
  expect(await screen.findByRole("heading", { name: "Piece 1" })).toBeVisible();
});

it("shows quick taps at once and sends only the last quantity", async () => {
  const user = show();
  await screen.findByRole("heading", { name: "Piece 1" });
  for (let tap = 0; tap < 3; tap++) await user.click(more("Piece 1"));
  expect(quantity("Piece 1")).toHaveTextContent("4");
  // The old subtotal is dimmed until the server has the new one.
  expect(screen.getByRole("definition").closest("[aria-busy]")).toHaveAttribute(
    "aria-busy",
    "true",
  );
  await waitFor(() => expect(screen.getByRole("definition")).toHaveTextContent("600 EGP"));
  expect(api.calls.filter(({ method }) => method === "PATCH")).toEqual([
    { method: "PATCH", path: "/cart/items/1", body: { quantity: 4 } },
  ]);
  expect(screen.getByLabelText("Bag count")).toHaveTextContent("6");
});

it.each([
  [refusals.outOfStock, "That many are not available right now"],
  [refusals.lineFull, "You can have up to 10 of each option"],
  ["offline", "Could not save the change. Try again"],
] as const)("puts a refused quantity back and says why (%o)", async (refusal, message) => {
  api.refuse("PATCH /cart/items/1", refusal);
  const user = show();
  await screen.findByRole("heading", { name: "Piece 1" });
  await user.click(more("Piece 1"));
  expect(quantity("Piece 1")).toHaveTextContent("2");
  expect(await screen.findByText(message)).toBeVisible();
  await waitFor(() => expect(quantity("Piece 1")).toHaveTextContent("1"));
  expect(screen.getByLabelText("Bag count")).toHaveTextContent("3");
});

it("reads the bag again when a line turns out to be gone", async () => {
  const user = show();
  await screen.findByRole("heading", { name: "Piece 1" });
  // Another tab removed it.
  api.saved.cart.delete(1);
  api.refuse("PATCH /cart/items/1", refusals.lineGone);
  await user.click(more("Piece 1"));
  expect(await screen.findByText("Your bag has changed. Check it before you go on")).toBeVisible();
  await waitFor(() => expect(screen.queryByRole("heading", { name: "Piece 1" })).toBeNull());
  expect(screen.getByRole("heading", { name: "Piece 2" })).toBeVisible();
});

it("removes a line, says so and moves the focus to the next one, then to the empty bag", async () => {
  const user = show();
  // Newest first: 2, then 1.
  await screen.findByRole("heading", { name: "Piece 2" });
  const release = api.hold("DELETE /cart/items/2");
  await user.click(removeButton("Piece 2"));
  expect(row("Piece 2").querySelector("[aria-busy='true']")).not.toBeNull();
  release();
  await waitFor(() => expect(screen.queryByRole("heading", { name: "Piece 2" })).toBeNull());
  expect(screen.getByText("Piece 2 was removed from your bag")).toBeInTheDocument();
  await waitFor(() => expect(row("Piece 1")).toHaveFocus());

  await user.click(removeButton("Piece 1"));
  await waitFor(() => expect(screen.getByRole("link", { name: "See what's new" })).toHaveFocus());
  expect(screen.getByLabelText("Bag count")).toHaveTextContent("0");
});

it("keeps a line and the focus when it could not be removed", async () => {
  api.refuse("DELETE /cart/items/2", "offline");
  const user = show();
  await screen.findByRole("heading", { name: "Piece 2" });
  await user.click(removeButton("Piece 2"));
  expect(await screen.findByText("Could not save the change. Try again")).toBeVisible();
  expect(removeButton("Piece 2")).toHaveFocus();
});

it("offers only Remove for a line that cannot be bought any more", async () => {
  api.answer("GET /cart", {
    lines: [fakeLine(5, 2, { available: false, maxQuantity: 0, lineTotal: 0 })],
    itemsCount: 2,
    subtotal: 0,
  });
  show();
  await screen.findByRole("heading", { name: "Piece 5" });
  expect(within(row("Piece 5")).getAllByRole("button")).toEqual([removeButton("Piece 5")]);
  expect(within(row("Piece 5")).queryByRole("link")).toBeNull();
  expect(screen.getByText("No longer available. Remove it from your bag")).toBeVisible();
});

it("reads the bag again when she comes back to the page", async () => {
  show();
  await screen.findByRole("heading", { name: "Piece 1" });
  api.saved.cart.set(3, 1);
  window.dispatchEvent(new Event("visibilitychange"));
  expect(await screen.findByRole("heading", { name: "Piece 3" })).toBeVisible();
});
