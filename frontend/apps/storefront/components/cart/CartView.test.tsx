import { LocaleProvider } from "@dar-khadija/ui";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import ar from "../../../../packages/i18n/src/messages/ar.json";
import en from "../../../../packages/i18n/src/messages/en.json";
import { fakeLine, fakeShopApi, refusals } from "@/lib/shop/fakeShopApi";
import { useBagClosed } from "@/lib/shop/bagClosed";
import { ShopProvider, useCartCount } from "@/lib/shop/ShopProvider";
import { CartView } from "./CartView";

let api: ReturnType<typeof fakeShopApi>;
/** What the page behind the drawer does when it is closed. */
const closed = vi.fn();

/** `setOpen(false)` closes the drawer around the bag; `leave` goes to another page. */
function show(locale: "ar" | "en" = "en") {
  const query = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  function Count() {
    useBagClosed(closed);
    return <output aria-label="Bag count">{useCartCount()}</output>;
  }
  const page = (open: boolean) => (
    <NextIntlClientProvider
      messages={locale === "ar" ? ar : en}
      locale={locale}
      timeZone="Africa/Cairo"
    >
      <LocaleProvider locale={locale}>
        <QueryClientProvider client={query}>
          <ShopProvider>
            <CartView locale={locale} layout="page" open={open} />
            <Count />
          </ShopProvider>
        </QueryClientProvider>
      </LocaleProvider>
    </NextIntlClientProvider>
  );
  const { rerender, unmount } = render(page(true));
  return Object.assign(userEvent.setup(), {
    setOpen: (open: boolean) => rerender(page(open)),
    leave: unmount,
  });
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
  closed.mockReset();
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const checkout = () => screen.queryByRole("link", { name: "Checkout" });

it("says it is loading, then lists the lines and the subtotal without a total", async () => {
  const release = api.hold("GET /cart");
  show();
  expect(screen.getByText("Loading your bag")).toBeInTheDocument();
  release();
  await screen.findByRole("heading", { name: "Piece 2" });
  expect(screen.queryByText("Loading your bag")).toBeNull();
  expect(screen.getByRole("link", { name: "Piece 2" })).toHaveAttribute("href", "/en/p/piece-2");
  expect(quantity("Piece 2")).toHaveTextContent("2");
  expect(screen.getAllByRole("definition").map((value) => value.textContent)).toEqual(["300 EGP"]);
  expect(checkout()).toHaveAttribute("href", "/en/checkout");
});

it("cannot go to the checkout while nothing in the bag can be bought", async () => {
  api.answer("GET /cart", {
    lines: [
      fakeLine(5, 2, {
        available: false,
        maxQuantity: 0,
        lineTotal: 0,
        warnings: ["OUT_OF_STOCK"],
      }),
    ],
    itemsCount: 2,
    subtotal: 0,
  });
  show();
  expect(await screen.findByRole("button", { name: "Checkout" })).toBeDisabled();
  expect(checkout()).toBeNull();
});

it("goes to the checkout with one line that can be bought", async () => {
  api.answer("GET /cart", {
    lines: [
      fakeLine(5, 2, {
        available: false,
        maxQuantity: 0,
        lineTotal: 0,
        warnings: ["OUT_OF_STOCK"],
      }),
      fakeLine(6, 1),
    ],
    itemsCount: 3,
    subtotal: 100,
  });
  show();
  await screen.findByRole("heading", { name: "Piece 6" });
  expect(checkout()).toHaveAttribute("href", "/en/checkout");
});

it("waits for a changed quantity before the checkout", async () => {
  const user = show();
  await screen.findByRole("heading", { name: "Piece 1" });
  await user.click(more("Piece 1"));
  // The checkout would still show the old number.
  expect(checkout()).toHaveAttribute("aria-disabled", "true");
  await waitFor(() => expect(checkout()).not.toHaveAttribute("aria-disabled"));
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
    { method: "PATCH", path: "/cart/items/1", body: { quantity: 4, unitPrice: 100 } },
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

it.each([
  ["UNAVAILABLE", "No longer available. Remove it from your bag"],
  ["OUT_OF_STOCK", "Sold out. Remove it from your bag"],
] as const)("offers only Remove for a line that is %s", async (warning, note) => {
  api.answer("GET /cart", {
    lines: [
      fakeLine(5, 2, { available: false, maxQuantity: 0, lineTotal: 0, warnings: [warning] }),
    ],
    itemsCount: 2,
    subtotal: 0,
  });
  show();
  await screen.findByRole("heading", { name: "Piece 5" });
  expect(within(row("Piece 5")).getAllByRole("button")).toEqual([removeButton("Piece 5")]);
  expect(within(row("Piece 5")).queryByRole("link")).toBeNull();
  expect(screen.getByText(note)).toBeVisible();
});

it("reads the bag again when she comes back to the page", async () => {
  show();
  await screen.findByRole("heading", { name: "Piece 1" });
  api.saved.cart.set(3, 1);
  window.dispatchEvent(new Event("visibilitychange"));
  expect(await screen.findByRole("heading", { name: "Piece 3" })).toBeVisible();
});

/** Piece 1 became cheaper and fewer, piece 2 is as she left it and piece 3 sold out. */
const changedBag = {
  lines: [
    fakeLine(1, 7, {
      unitPrice: 1100,
      previousUnitPrice: 1200,
      previousQuantity: 9,
      lineTotal: 7700,
      warnings: ["PRICE_CHANGED", "QUANTITY_REDUCED"],
    }),
    fakeLine(2, 1),
    fakeLine(3, 1, { available: false, maxQuantity: 0, lineTotal: 0, warnings: ["OUT_OF_STOCK"] }),
  ],
  itemsCount: 9,
  subtotal: 7800,
};
const seenCalls = () => api.calls.filter(({ path }) => path === "/cart/seen");
const seenOnce = [
  {
    method: "POST",
    path: "/cart/seen",
    body: { lines: [{ variantId: 1, unitPrice: 1100, quantity: 7 }] },
  },
];

it("says on its line what changed, and once how many lines did", async () => {
  api.answer("GET /cart", changedBag);
  show();
  await screen.findByRole("heading", { name: "Piece 1" });
  expect(
    within(row("Piece 1")).getByText("Price changed: 1,100 EGP each, it was 1,200 EGP"),
  ).toBeVisible();
  expect(
    within(row("Piece 1")).getByText("Quantity lowered from 9 to 7, which is all that is left"),
  ).toBeVisible();
  expect(quantity("Piece 1")).toHaveTextContent("7");
  expect(row("Piece 2").querySelector(".text-warning")).toBeNull();
  expect(screen.getByText("2 items in your bag have changed")).toHaveAttribute("role", "status");
  expect(screen.getByLabelText("Bag count")).toHaveTextContent("9");
});

it("says it in Arabic, with Arabic digits", async () => {
  api.answer("GET /cart", changedBag);
  show("ar");
  expect(await screen.findByText("تغيّر السعر: ١٬١٠٠ ج.م للقطعة بدلًا من ١٬٢٠٠ ج.م")).toBeVisible();
  expect(screen.getByText("قلّلنا الكمية من ٩ إلى ٧، فهذا كل ما بقي")).toBeVisible();
  expect(screen.getByText("نفدت الكمية. أزيليه من حقيبتكِ")).toBeVisible();
  expect(screen.getByText("تغيّر منتجان في حقيبتكِ")).toBeInTheDocument();
});

it.each(["setOpen", "leave"] as const)(
  "tells the server once what she has seen when the bag goes away (%s)",
  async (how) => {
    api.answer("GET /cart", changedBag);
    const user = show();
    await screen.findByRole("heading", { name: "Piece 1" });
    expect(seenCalls()).toEqual([]);
    user[how](false);
    await waitFor(() => expect(seenCalls()).toEqual(seenOnce));
    if (how === "setOpen") user.leave();
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(seenCalls()).toEqual(seenOnce);
  },
);

it("reads the bag again without ending a notice, and then counts what it showed last", async () => {
  api.answer("GET /cart", changedBag);
  const user = show();
  await screen.findByText(/it was 1,200 EGP/);
  const [first, ...others] = changedBag.lines;
  api.answer("GET /cart", {
    ...changedBag,
    lines: [{ ...first, unitPrice: 1000, lineTotal: 7000 }, ...others],
  });
  window.dispatchEvent(new Event("visibilitychange"));
  await screen.findByText("Price changed: 1,000 EGP each, it was 1,200 EGP");
  expect(seenCalls()).toEqual([]);
  user.leave();
  await waitFor(() => expect(seenCalls()).toHaveLength(1));
  expect(seenCalls()[0]?.body).toEqual({
    lines: [{ variantId: 1, unitPrice: 1000, quantity: 7 }],
  });
});

it("sends nothing when no notice could end", async () => {
  api.answer("GET /cart", { ...changedBag, lines: changedBag.lines.slice(1) });
  const user = show();
  await screen.findByRole("heading", { name: "Piece 3" });
  user.leave();
  await new Promise((resolve) => setTimeout(resolve, 20));
  expect(seenCalls()).toEqual([]);
});

const applyButton = () => screen.getByRole("button", { name: "Apply" });
const amounts = () => screen.getAllByRole("definition").map((value) => value.textContent);

/** Opens the field and sends a code. */
async function useCode(user: ReturnType<typeof show>, code: string) {
  await screen.findByRole("heading", { name: "Piece 1" });
  await user.click(screen.getByRole("button", { name: "Have a discount code?" }));
  await user.type(screen.getByRole("textbox", { name: "Discount code" }), code);
  await user.click(applyButton());
}

it("takes a code off the bag and gives the subtotal back when she removes it", async () => {
  const user = show();
  const release = api.hold("POST /cart/coupon");
  await useCode(user, "eid20");
  // The checkout would still show the old price.
  expect(checkout()).toHaveAttribute("aria-disabled", "true");
  release();
  expect(await screen.findByText("Code EID20 is applied")).toBeInTheDocument();
  expect(amounts()).toEqual(["300 EGP", "−60 EGP", "240 EGP"]);
  expect(checkout()).not.toHaveAttribute("aria-disabled");

  await user.click(screen.getByRole("button", { name: "Remove code EID20" }));
  await waitFor(() => expect(amounts()).toEqual(["300 EGP"]));
  expect(api.saved.coupon).toBeNull();
});

it("keeps the code while the bag is too small for it, and brings the discount back", async () => {
  api = fakeShopApi({ cart: { 1: 1, 2: 2 }, coupon: "EID20" });
  const user = show();
  await screen.findByRole("heading", { name: "Piece 2" });
  expect(amounts()).toEqual(["300 EGP", "−60 EGP", "240 EGP"]);
  await user.click(within(row("Piece 2")).getByRole("button", { name: "Decrease" }));
  expect(await screen.findByText("Add 100 EGP to use this code")).toBeVisible();
  expect(amounts()).toEqual(["200 EGP"]);
  expect(screen.getByRole("button", { name: "Remove code EID20" })).toBeVisible();
  await user.click(more("Piece 2"));
  await waitFor(() => expect(amounts()).toEqual(["300 EGP", "−60 EGP", "240 EGP"]));
});

it("keeps the bag and what she typed when a code is refused", async () => {
  const user = show();
  await useCode(user, "NOPE");
  const field = screen.getByRole("textbox", { name: "Discount code" });
  await waitFor(() => expect(field).toHaveAccessibleDescription("This code isn't valid"));
  expect(field).toHaveValue("NOPE");
  expect(amounts()).toEqual(["300 EGP"]);
  // Coming back to the page reads the bag again and leaves the field alone.
  const reads = api.log().filter((call) => call === "GET /cart").length;
  window.dispatchEvent(new Event("visibilitychange"));
  await waitFor(() =>
    expect(api.log().filter((call) => call === "GET /cart")).toHaveLength(reads + 1),
  );
  expect(field).toHaveValue("NOPE");
});

it("reads the bag again when another tab emptied it before the code arrived", async () => {
  const user = show();
  await screen.findByRole("heading", { name: "Piece 1" });
  api.saved.cart.clear();
  api.refuse("POST /cart/coupon", refusals.bagEmpty);
  await useCode(user, "EID20");
  expect(await screen.findByRole("heading", { name: "Your bag is empty" })).toBeVisible();
});

it("says when the code could not be removed", async () => {
  api = fakeShopApi({ cart: { 1: 3 }, coupon: "EID20" });
  api.refuse("DELETE /cart/coupon", "offline");
  const user = show();
  await user.click(await screen.findByRole("button", { name: "Remove code EID20" }));
  expect(await screen.findByText("Could not save the change. Try again")).toBeVisible();
  expect(amounts()).toEqual(["300 EGP", "−60 EGP", "240 EGP"]);
});

it("tells the page behind it once it is closed and her last change has its answer", async () => {
  const user = show();
  await screen.findByRole("heading", { name: "Piece 2" });
  expect(closed).not.toHaveBeenCalled();
  user.setOpen(false);
  await waitFor(() => expect(closed).toHaveBeenCalledOnce());

  user.setOpen(true);
  await user.click(more("Piece 2"));
  user.setOpen(false);
  expect(closed).toHaveBeenCalledOnce();
  await waitFor(() => expect(closed).toHaveBeenCalledTimes(2));
  expect(api.saved.cart.get(2)).toBe(3);
});
