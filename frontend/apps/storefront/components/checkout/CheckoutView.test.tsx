import type { components } from "@dar-khadija/api-client";
import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import en from "../../../../packages/i18n/src/messages/en.json";
import type { Address } from "@/lib/auth/useAddresses";
import { bagClosed } from "@/lib/shop/bagClosed";
import { fakeCoupon, fakeLine, fakeShopApi, refusals } from "@/lib/shop/fakeShopApi";
import { ShopProvider } from "@/lib/shop/ShopProvider";
import { accountPage, governorates, home, old, press } from "../account/accountPage";
import { CheckoutView } from "./CheckoutView";

type Quote = components["schemas"]["CheckoutView"];

const PLACE = "POST /api/v1/checkout/place-order";
const QUOTE = "GET /api/v1/checkout";
const ADDRESSES = "GET /api/v1/me/addresses";
const WHATSAPP = "+201000000000";

const work: Address = {
  ...home,
  id: 13,
  label: "Work",
  governorateId: 2,
  governorate: "Giza",
  city: "Dokki",
  isDefault: false,
};

/** Two pieces for 500, and 50 for the delivery once an address is chosen. */
const bag: Quote = {
  lines: [fakeLine(1, 2), fakeLine(2, 1, { unitPrice: 300, lineTotal: 300 })],
  leftOut: [],
  itemsCount: 3,
  subtotal: 500,
  discount: 0,
  coupon: null,
  shipping: null,
  total: null,
  freeShipping: null,
  blockedBy: null,
  maxTotal: null,
};
const delivered = (quote: Quote, fee = 50): Quote => ({
  ...quote,
  shipping: { fee, deliveryDaysMin: 1, deliveryDaysMax: 3, isFree: fee === 0 },
  total: quote.subtotal - quote.discount + fee,
});
/** 20% off her 500, with the code EID20. */
const discounted: Quote = { ...bag, discount: 100, coupon: fakeCoupon() };

let page: ReturnType<typeof accountPage>;
/** Her bag, which has a client of its own. */
let shop: ReturnType<typeof fakeShopApi>;
const countEvent = vi.hoisted(() => vi.fn());
vi.mock("@/lib/visits", () => ({ countEvent }));

const replace = vi.fn();

/** What GET /checkout says from now on, with the delivery once she has chosen where. */
const quoteIs = (quote: Quote, fee?: number) =>
  page.always(QUOTE, (request: Request) =>
    new URL(request.url).searchParams.has("governorateId") ? delivered(quote, fee) : quote,
  );

beforeEach(() => {
  page = accountPage();
  shop = fakeShopApi({ cart: { 1: 2, 2: 1 } });
  page.always(ADDRESSES, [home, work, old]);
  page.always("GET /api/v1/governorates", governorates);
  quoteIs(bag);
  replace.mockReset();
  countEvent.mockReset();
  vi.stubGlobal("location", { ...window.location, replace });
});
afterEach(() => vi.unstubAllGlobals());

const load = (whatsApp: string | null = WHATSAPP, locale: "ar" | "en" = "en") =>
  page.open(
    <ShopProvider>
      <CheckoutView locale={locale} whatsApp={whatsApp} />
    </ShopProvider>,
    locale,
  );
async function open({
  whatsApp = WHATSAPP,
  locale = "en",
}: { whatsApp?: string | null; locale?: "ar" | "en" } = {}) {
  load(whatsApp, locale);
  await waitFor(() => expect(screen.queryByText(/Loading your order|جاري تحميل/)).toBeNull());
}
const address = (name: string) => screen.getByRole("radio", { name });
const field = (name: string) => screen.getByRole("textbox", { name });
const placeButton = () => screen.getByRole("button", { name: "Place order" });
const isReady = () => waitFor(() => expect(placeButton()).not.toHaveAttribute("aria-busy", "true"));
const totals = () =>
  within(screen.getByRole("region", { name: "Order summary" }))
    .getAllByRole("definition")
    .map((value) => value.textContent);
const placed = () => page.reply({ orderNumber: "DK-261223-0007", total: 550 });
/** Places the order and gives back everything it sent. */
async function place() {
  await isReady();
  await press("Place order");
}
const sent = async () => (await page.bodies(PLACE)).at(-1);
const messageNow = () => document.querySelector<HTMLElement>("[data-checkout-message]");
const message = () =>
  waitFor(() => {
    const found = messageNow();
    if (!found) throw new Error("No message");
    return found;
  });

async function fillInAddress() {
  await userEvent.selectOptions(screen.getByRole("combobox", { name: "Governorate" }), "Giza");
  await userEvent.type(field("City"), "Dokki");
  await userEvent.type(field("Street"), "Tahrir");
  await userEvent.type(field("Building or villa number"), "7");
}

it("needs one tap when she has a default address", async () => {
  await open();
  expect(address("Home")).toBeChecked();
  await isReady();
  expect(countEvent.mock.calls).toEqual([["begin_checkout"]]);
  expect(screen.getByText("Delivery 50 EGP")).toBeVisible();
  expect(screen.getByText("Arrives in 1 to 3 days")).toBeVisible();
  expect(totals()).toEqual(["500 EGP", "50 EGP", "550 EGP"]);
  expect(screen.getByText("Cash on delivery")).toBeVisible();

  placed();
  await place();
  await waitFor(() =>
    expect(replace).toHaveBeenCalledExactlyOnceWith("/en/checkout/success/DK-261223-0007"),
  );
  expect(countEvent.mock.calls).toEqual([["begin_checkout"], ["order_placed"]]);
  expect(await sent()).toEqual({
    seen: {
      lines: [
        { variantId: 1, quantity: 2, unitPrice: 100 },
        { variantId: 2, quantity: 1, unitPrice: 300 },
      ],
      discount: 0,
      couponCode: null,
      shippingFee: 50,
      total: 550,
    },
    idempotencyKey: expect.stringMatching(/^[\da-f-]{36}$/) as string,
    addressId: 11,
    address: null,
    recipient: null,
    note: null,
  });
});

it("asks for the delivery to the address she chooses", async () => {
  await open();
  await isReady();
  await userEvent.click(address("Work"));
  await isReady();
  const asked = page.network.mock.calls
    .map(([request]) => new URL(request.url))
    .filter(({ pathname }) => pathname === "/api/v1/checkout")
    .map(({ searchParams }) => searchParams.get("governorateId"));
  expect(asked).toEqual(["1", "2"]);
  placed();
  await place();
  await waitFor(async () => expect(await sent()).toMatchObject({ addressId: 13 }));
});

it("shows an address that is not served, says why and never chooses it", async () => {
  page.always(ADDRESSES, [{ ...old, isDefault: true }]);
  await open();
  expect(address("Smouha")).toBeDisabled();
  expect(address("Smouha")).toHaveAccessibleDescription(/We don’t deliver to Alexandria for now/);
  expect(address("Smouha")).not.toBeChecked();
  expect(totals()).toEqual(["500 EGP", "Added once you choose an address"]);

  await place();
  expect(await message()).toHaveTextContent("Choose a delivery address first.");
  expect(await message()).toHaveFocus();
  expect(await page.bodies(PLACE)).toEqual([]);
});

it("saves a new address first and then uses it", async () => {
  await open();
  await userEvent.click(address("Another address"));
  expect(screen.getByRole("checkbox", { name: "Save this address in your account" })).toBeChecked();
  // The page has one primary button, and that places the order.
  await fillInAddress();
  page.reply([home, work, old, { ...work, id: 14, label: null, city: "New Dokki" }]);
  await press("Use this address");
  await waitFor(() => expect(address("New Dokki")).toBeChecked());
  expect(address("New Dokki")).toHaveFocus();
  expect(screen.queryByRole("textbox", { name: "City" })).toBeNull();
  expect(await page.bodies("POST /api/v1/me/addresses")).toMatchObject([
    { governorateId: 2, city: "Dokki", street: "Tahrir", building: "7" },
  ]);

  await isReady();
  placed();
  await place();
  await waitFor(async () => expect(await sent()).toMatchObject({ addressId: 14, address: null }));
});

it("uses a new address for this order only, and lets her change it", async () => {
  await open();
  await userEvent.click(address("Another address"));
  await fillInAddress();
  await userEvent.click(screen.getByRole("checkbox", { name: /Save this address/ }));
  await press("Use this address");
  await waitFor(() => expect(address("Another address")).toHaveFocus());
  expect(address("Another address")).toHaveAccessibleDescription(/Tahrir/);
  expect(await page.bodies("POST /api/v1/me/addresses")).toEqual([]);

  await press("Edit this address");
  expect(field("City")).toHaveValue("Dokki");
  expect(screen.getByRole("checkbox", { name: /Save this address/ })).not.toBeChecked();
  await userEvent.type(field("Floor (optional)"), "3");
  await press("Use this address");

  await isReady();
  placed();
  await place();
  await waitFor(async () =>
    expect(await sent()).toMatchObject({
      addressId: null,
      address: { governorateId: 2, city: "Dokki", street: "Tahrir", building: "7", floor: "3" },
    }),
  );
});

it("opens the form at once for a customer without an address", async () => {
  page.always(ADDRESSES, []);
  await open();
  expect(screen.queryByRole("radiogroup", { name: "Delivery address" })).toBeNull();
  expect(field("City")).toBeVisible();
  // Nothing takes the focus while the page opens.
  expect(document.body).toHaveFocus();
});

it("takes the open form with the order, and asks again because the delivery is new", async () => {
  page.always(ADDRESSES, []);
  await open();
  await place();
  expect(screen.getByRole("combobox", { name: "Governorate" })).toHaveFocus();
  await fillInAddress();
  page.reply([{ ...work, id: 14, isDefault: true }]);
  await place();
  expect(await message()).toHaveTextContent(
    "We added delivery to the total. Check it, then place your order.",
  );
  expect(await message()).toHaveFocus();
  await isReady();
  expect(totals()).toEqual(["500 EGP", "50 EGP", "550 EGP"]);
  expect(await page.bodies(PLACE)).toEqual([]);
});

it("offers no saving to a customer with ten addresses", async () => {
  page.always(
    ADDRESSES,
    Array.from({ length: 10 }, (_, index) => ({
      ...home,
      id: 20 + index,
      label: `Home ${index}`,
      isDefault: index === 0,
    })),
  );
  await open();
  await userEvent.click(address("Another address"));
  expect(screen.queryByRole("checkbox", { name: /Save this address/ })).toBeNull();
  await fillInAddress();
  await press("Use this address");
  await waitFor(() => expect(address("Another address")).toHaveFocus());
  expect(await page.bodies("POST /api/v1/me/addresses")).toEqual([]);
});

it("delivers to someone else, on this order only", async () => {
  await open();
  expect(screen.queryByRole("textbox", { name: "Recipient’s name" })).toBeNull();
  await userEvent.click(screen.getByRole("checkbox", { name: "Deliver to someone else" }));
  await place();
  await waitFor(() => expect(field("Recipient’s name")).toHaveFocus());
  expect(field("Recipient’s name")).toBeInvalid();
  expect(field("Recipient’s mobile number")).toBeInvalid();
  expect(await page.bodies(PLACE)).toEqual([]);

  await userEvent.type(field("Recipient’s name"), "سارة علي");
  await userEvent.type(field("Recipient’s mobile number"), "01112345678");
  await userEvent.type(field("Note on the order (optional)"), "After five");
  placed();
  await place();
  await waitFor(async () =>
    expect(await sent()).toMatchObject({
      recipient: { name: "سارة علي", phone: "1112345678" },
      note: "After five",
    }),
  );
});

it("sends no recipient after she changed her mind", async () => {
  await open();
  const other = screen.getByRole("checkbox", { name: "Deliver to someone else" });
  await userEvent.click(other);
  await userEvent.type(field("Recipient’s name"), "سارة");
  await userEvent.click(other);
  placed();
  await place();
  await waitFor(async () => expect(await sent()).toMatchObject({ recipient: null }));
});

it("sets apart what cannot be ordered, with the reason", async () => {
  quoteIs({
    ...bag,
    leftOut: [
      fakeLine(3, 1, { available: false, lineTotal: 0, warnings: ["OUT_OF_STOCK"] }),
      fakeLine(4, 1, { available: false, lineTotal: 0, warnings: ["UNAVAILABLE"] }),
    ],
  });
  await open();
  const apart = within(screen.getByRole("region", { name: "Not in this order" }));
  expect(apart.getAllByRole("listitem").map((line) => line.textContent)).toEqual([
    expect.stringMatching(/Piece 3.*Sold out/) as string,
    expect.stringMatching(/Piece 4.*No longer available/) as string,
  ]);
  const pieces = within(screen.getByRole("region", { name: "Your pieces" }));
  expect(pieces.getByText("Piece 1")).toBeVisible();
  // Read-only: changing them is what the bag is for.
  expect(pieces.queryByRole("button")).toBeNull();
  expect(pieces.getByRole("link", { name: "Edit bag" })).toHaveAttribute("href", "/en/cart");
});

it("says at the top that she has too many open orders, in place of the form", async () => {
  quoteIs({ ...bag, blockedBy: "TOO_MANY_OPEN_ORDERS" });
  await open();
  expect(
    screen.getByRole("heading", { name: "You have orders that haven’t arrived yet" }),
  ).toBeVisible();
  expect(screen.getByRole("link", { name: "My orders" })).toHaveAttribute(
    "href",
    "/en/account/orders",
  );
  expect(screen.getByRole("link", { name: "Ask us on WhatsApp" })).toHaveAttribute(
    "href",
    "https://wa.me/201000000000",
  );
  expect(screen.queryByRole("button", { name: "Place order" })).toBeNull();
  expect(screen.queryByRole("radio")).toBeNull();
});

it("names the most an order can come to, and keeps the form", async () => {
  quoteIs({ ...bag, blockedBy: "COD_LIMIT_EXCEEDED", maxTotal: 400 });
  await open();
  await isReady();
  const why = await message();
  expect(why).toHaveTextContent("The most one order can come to is 400 EGP.");
  expect(within(why).getByRole("link", { name: "Edit bag" })).toHaveAttribute("href", "/en/cart");
  expect(within(why).getByRole("link", { name: "Ask us on WhatsApp" })).toBeVisible();
  expect(placeButton()).toBeDisabled();
  expect(address("Home")).toBeChecked();
});

it.each(["TOO_MANY_OPEN_ORDERS", "COD_LIMIT_EXCEEDED"] as const)(
  "leaves WhatsApp out when the shop has no number: %s",
  async (blockedBy) => {
    quoteIs({ ...bag, blockedBy, maxTotal: 400 });
    await open({ whatsApp: null });
    expect(screen.queryByRole("link", { name: /WhatsApp/ })).toBeNull();
    expect(screen.getByText(/haven’t arrived yet|The most one order/)).toBeVisible();
  },
);

it("leads to the new pieces when her bag is empty", async () => {
  quoteIs({ ...bag, lines: [], itemsCount: 0, subtotal: 0 });
  await open();
  expect(screen.getByRole("heading", { name: "Your bag is empty" })).toBeVisible();
  expect(screen.getByRole("link", { name: "See what's new" })).toHaveAttribute("href", "/en/new");
  expect(screen.queryByRole("button", { name: "Place order" })).toBeNull();
});

it("leads back to a bag of which nothing can be ordered", async () => {
  const gone = fakeLine(3, 1, { available: false, lineTotal: 0, warnings: ["OUT_OF_STOCK"] });
  quoteIs({ ...bag, lines: [], leftOut: [gone], itemsCount: 0, subtotal: 0 });
  await open();
  expect(
    screen.getByRole("heading", { name: "Nothing in your bag can be ordered now" }),
  ).toBeVisible();
  expect(screen.getByRole("link", { name: "View bag" })).toHaveAttribute("href", "/en/cart");
});

const dearer: Quote = {
  ...bag,
  lines: [
    fakeLine(1, 2, {
      unitPrice: 150,
      previousUnitPrice: 100,
      lineTotal: 300,
      warnings: ["PRICE_CHANGED"],
    }),
    fakeLine(2, 1, { unitPrice: 300, lineTotal: 300 }),
  ],
  subtotal: 600,
};

it("shows the new prices after a refusal, marks them, and she confirms again", async () => {
  await open();
  await isReady();
  quoteIs(dearer);
  page.refuse(409, { code: "PRICE_CHANGED" });
  await place();

  expect(await message()).toHaveTextContent("The price changed before you placed the order.");
  expect(await message()).toHaveFocus();
  expect(totals()).toEqual(["600 EGP", "50 EGP", "650 EGP"]);
  expect(screen.getByText("Price changed: 150 EGP each, it was 100 EGP")).toBeVisible();
  expect(screen.getByText("Total changed: 650 EGP, it was 550 EGP")).toBeVisible();
  expect(replace).not.toHaveBeenCalled();

  placed();
  await place();
  await waitFor(() => expect(replace).toHaveBeenCalledOnce());
  const [first, second] = await page.bodies(PLACE);
  expect(second).toMatchObject({ seen: { total: 650, shippingFee: 50 } });
  // One key for the whole visit, so nothing is ever ordered twice.
  expect(second?.idempotencyKey).toBe(first?.idempotencyKey);
});

it("marks a delivery that became dearer", async () => {
  await open();
  await isReady();
  quoteIs(bag, 70);
  page.refuse(409, { code: "PRICE_CHANGED" });
  await place();
  expect(await screen.findByText("Shipping changed: 70 EGP, it was 50 EGP")).toBeVisible();
  expect(screen.getByText("Total changed: 570 EGP, it was 550 EGP")).toBeVisible();
});

it.each([
  ["BAG_CHANGED", "Your bag has changed."],
  ["OUT_OF_STOCK", "Not every piece is still available."],
])("reads the bag again after %s", async (code, text) => {
  await open();
  await isReady();
  const [first] = bag.lines;
  quoteIs({ ...bag, lines: first ? [first] : [], itemsCount: 2, subtotal: 200 });
  page.refuse(409, { code });
  await place();
  expect(await message()).toHaveTextContent(text);
  expect(await message()).toHaveFocus();
  expect(screen.queryByText("Piece 2")).toBeNull();
  expect(totals()).toEqual(["200 EGP", "50 EGP", "250 EGP"]);
});

it("shows the empty bag when everything in it is gone, and puts the focus there", async () => {
  await open();
  await isReady();
  quoteIs({ ...bag, lines: [], itemsCount: 0, subtotal: 0 });
  page.refuse(409, { code: "CART_EMPTY" });
  await place();
  await waitFor(() => expect(screen.getByRole("link", { name: "See what's new" })).toHaveFocus());
});

it.each([
  ["TOO_MANY_OPEN_ORDERS", "You have orders that haven’t arrived yet"],
  ["COD_LIMIT_EXCEEDED", "The most one order can come to is 400 EGP."],
] as const)("shows the limit that the order met: %s", async (blockedBy, text) => {
  await open();
  await isReady();
  quoteIs({ ...bag, blockedBy, maxTotal: 400 });
  page.refuse(409, { code: blockedBy });
  await place();
  expect(await screen.findByText(text)).toBeVisible();
  // She pressed a button that is off or gone now.
  await waitFor(() => expect(document.body).not.toHaveFocus());
});

it.each([
  [409, "GOVERNORATE_NOT_SERVED", "We no longer deliver to this governorate."],
  [404, "ADDRESS_NOT_FOUND", "This address no longer exists."],
])("asks for another address after %s %s", async (status, code, text) => {
  await open();
  await isReady();
  page.always(
    ADDRESSES,
    code === "ADDRESS_NOT_FOUND" ? [work] : [{ ...home, deliverable: false }, work],
  );
  page.refuse(status, { code });
  await place();
  expect(await message()).toHaveTextContent(text);
  expect(await message()).toHaveFocus();
  expect(address("Work")).not.toBeChecked();
  if (code === "GOVERNORATE_NOT_SERVED") expect(address("Home")).toBeDisabled();
  await userEvent.click(address("Work"));
  placed();
  await place();
  await waitFor(() => expect(replace).toHaveBeenCalledOnce());
  expect(await sent()).toMatchObject({ addressId: 13 });
});

it("can be tried again when the answer was lost, and nothing is ordered twice", async () => {
  await open();
  await isReady();
  page.network.mockRejectedValueOnce(new TypeError("Failed to fetch"));
  await place();
  expect(await message()).toHaveTextContent("it won’t be placed twice");
  expect(await message()).toHaveFocus();
  placed();
  await place();
  await waitFor(() => expect(replace).toHaveBeenCalledOnce());
  const [first, second] = await page.bodies(PLACE);
  expect(second).toEqual(first);
});

it("tries a conflict once more by itself, with the same key", async () => {
  await open();
  await isReady();
  page.refuse(409, { code: "CONCURRENCY_CONFLICT" });
  placed();
  await place();
  await waitFor(() => expect(replace).toHaveBeenCalledOnce());
  const [first, second, ...others] = await page.bodies(PLACE);
  expect(second).toEqual(first);
  expect(others).toEqual([]);
  expect(messageNow()).toBeNull();
});

it("says so when the conflict stays", async () => {
  await open();
  await isReady();
  page.refuse(409, { code: "CONCURRENCY_CONFLICT" });
  page.refuse(409, { code: "CONCURRENCY_CONFLICT" });
  await place();
  expect(await message()).toHaveTextContent("We couldn’t place the order just now. Try again.");
  expect(await page.bodies(PLACE)).toHaveLength(2);
});

it.each([
  [403, "CUSTOMER_BLOCKED", "This account can’t place orders."],
  [429, "RATE_LIMITED", "Too many requests in a short time."],
  [500, "INTERNAL_ERROR", "We’re not sure your order reached us."],
])("says why nothing was ordered: %s %s", async (status, code, text) => {
  await open();
  await isReady();
  page.refuse(status, { code });
  await place();
  expect(await message()).toHaveTextContent(text);
  expect(await message()).toHaveFocus();
});

it("says at the field what the server refuses", async () => {
  await open();
  await userEvent.click(screen.getByRole("checkbox", { name: "Deliver to someone else" }));
  await userEvent.type(field("Recipient’s name"), "Sara");
  await userEvent.type(field("Recipient’s mobile number"), "01112345678");
  await isReady();
  page.refuse(400, {
    code: "VALIDATION_FAILED",
    errors: { note: ["x"], recipientName: ["x"] },
  });
  await place();
  await waitFor(() => expect(field("Recipient’s name")).toHaveFocus());
  expect(field("Recipient’s name")).toBeInvalid();
  expect(field("Note on the order (optional)")).toBeInvalid();
  expect(messageNow()).toBeNull();
});

it("opens the address again when the server refuses a part of it", async () => {
  page.always(ADDRESSES, []);
  await open();
  await fillInAddress();
  await userEvent.click(screen.getByRole("checkbox", { name: /Save this address/ }));
  await press("Use this address");
  await isReady();
  page.refuse(400, { code: "VALIDATION_FAILED", errors: { street: ["x"] } });
  await place();
  expect(await message()).toHaveTextContent("Check the address, then place the order again.");
  expect(field("Street")).toHaveValue("Tahrir");
});

it("is busy while the order is on its way, and takes one press", async () => {
  await open();
  await isReady();
  let answer: (response: Response) => void = () => {};
  page.network.mockReturnValueOnce(new Promise((resolve) => (answer = resolve)));
  await userEvent.dblClick(placeButton());
  expect(placeButton()).toHaveAttribute("aria-busy", "true");
  answer(Response.json({ orderNumber: "DK-261223-0007", total: 550 }, { status: 201 }));
  await waitFor(() => expect(replace).toHaveBeenCalledOnce());
  // Until the confirmation is there, the button must not look ready again.
  expect(placeButton()).toHaveAttribute("aria-busy", "true");
  expect(await page.bodies(PLACE)).toHaveLength(1);
});

it("makes a new key for a new visit", async () => {
  await open();
  placed();
  await place();
  await waitFor(() => expect(replace).toHaveBeenCalledOnce());
  document.body.replaceChildren();
  await open();
  placed();
  await place();
  await waitFor(() => expect(replace).toHaveBeenCalledTimes(2));
  const [first, second] = await page.bodies(PLACE);
  expect(second?.idempotencyKey).not.toBe(first?.idempotencyKey);
});

it("offers a retry when the page cannot be loaded", async () => {
  page.network.mockImplementationOnce(() =>
    Promise.resolve(
      Response.json({ title: "x", status: 400, code: "BAD_REQUEST" }, { status: 400 }),
    ),
  );
  load(null);
  expect(await screen.findByRole("alert")).toHaveTextContent("We couldn’t load your order.");
  await press("Try again");
  expect(await screen.findByRole("button", { name: "Place order" })).toBeVisible();
});

it("speaks Arabic, with Arabic digits", async () => {
  await open({ locale: "ar" });
  expect(await screen.findByText("التوصيل ٥٠ ج.م")).toBeVisible();
  expect(screen.getByText("يصلكِ خلال ١ إلى ٣ أيام")).toBeVisible();
  expect(screen.getByRole("button", { name: "تأكيد الطلب" })).toBeVisible();
  expect(screen.getByText("الدفع عند الاستلام")).toBeVisible();
});

const quotes = () =>
  page.network.mock.calls.filter(([request]) => request.url.includes("/api/v1/checkout?")).length;
const codeField = () => screen.getByRole("textbox", { name: "Discount code" });
const removeCode = () => screen.getByRole("button", { name: "Remove code EID20" });
async function useCode(code: string) {
  await press("Have a discount code?");
  await userEvent.type(codeField(), `${code}{Enter}`);
}

it("takes a code at the checkout, and she agrees to the total after it", async () => {
  await open();
  await isReady();
  quoteIs(discounted);
  await useCode("eid20");
  await waitFor(() => expect(removeCode()).toBeVisible());
  await isReady();
  expect(shop.log()).toContain("POST /cart/coupon");
  expect(screen.getAllByRole("term").map((label) => label.textContent)).toEqual([
    "Subtotal",
    "Discount (EID20)",
    "Shipping",
    "Total",
  ]);
  expect(totals()).toEqual(["500 EGP", "−100 EGP", "50 EGP", "450 EGP"]);
  // She changed it herself, so there is nothing to explain, and the focus is where the field was.
  expect(messageNow()).toBeNull();
  expect(screen.queryByText(/^Discount changed/)).toBeNull();
  expect(document.activeElement).toContainElement(removeCode());

  placed();
  await place();
  await waitFor(() => expect(replace).toHaveBeenCalledOnce());
  expect(await sent()).toMatchObject({
    seen: { discount: 100, couponCode: "EID20", shippingFee: 50, total: 450 },
  });
});

it("says at the field why a code is refused, and changes nothing", async () => {
  await open();
  await isReady();
  const before = quotes();
  await useCode("WRONG");
  await waitFor(() => expect(codeField()).toHaveAccessibleDescription("This code isn't valid"));
  expect(codeField()).toHaveValue("WRONG");
  expect(quotes()).toBe(before);
  expect(placeButton()).not.toHaveAttribute("aria-busy", "true");
});

it("shows the empty bag when another tab emptied it before she used her code", async () => {
  await open();
  await isReady();
  quoteIs({ ...bag, lines: [], itemsCount: 0, subtotal: 0 });
  shop.refuse("POST /cart/coupon", refusals.bagEmpty);
  await useCode("EID20");
  expect(await screen.findByRole("heading", { name: "Your bag is empty" })).toBeVisible();
});

it("cannot place the order while a code is on its way", async () => {
  await open();
  await isReady();
  const release = shop.hold("POST /cart/coupon");
  await useCode("EID20");
  expect(placeButton()).toHaveAttribute("aria-busy", "true");
  await userEvent.click(placeButton());
  expect(await page.bodies(PLACE)).toEqual([]);
  release();
  await isReady();
});

it("takes the code out again, with the full total", async () => {
  quoteIs(discounted);
  await open();
  await isReady();
  quoteIs(bag);
  await userEvent.click(removeCode());
  await waitFor(() => expect(totals()).toEqual(["500 EGP", "50 EGP", "550 EGP"]));
  expect(shop.log()).toContain("DELETE /cart/coupon");
  await waitFor(() =>
    expect(screen.getByRole("button", { name: "Have a discount code?" })).toHaveFocus(),
  );
});

it("keeps the discount and says so when the code could not be taken out", async () => {
  quoteIs(discounted);
  await open();
  await isReady();
  shop.refuse("DELETE /cart/coupon", refusals.down);
  await userEvent.click(removeCode());
  expect(await message()).toHaveTextContent(en.storefront.cart.changeFailed);
  expect(totals()).toEqual(["500 EGP", "−100 EGP", "50 EGP", "450 EGP"]);
});

it("says why a code in the bag gives nothing here", async () => {
  quoteIs({
    ...bag,
    coupon: fakeCoupon({ status: "WAITING", problem: "COUPON_FIRST_ORDER_ONLY" }),
  });
  await open();
  await isReady();
  expect(screen.getByText("This code is for first orders only")).toBeVisible();
  expect(totals()).toEqual(["500 EGP", "50 EGP", "550 EGP"]);
  placed();
  await place();
  await waitFor(async () =>
    expect(await sent()).toMatchObject({ seen: { discount: 0, couponCode: null } }),
  );
});

it("shows free delivery by a code, and asks for nothing more to reach it", async () => {
  const freeShipping = { threshold: 1500, remaining: 1000 };
  quoteIs({ ...bag, freeShipping });
  await open();
  await isReady();
  expect(screen.getByRole("progressbar")).toBeVisible();
  quoteIs({ ...bag, freeShipping, coupon: fakeCoupon({ type: "FreeShipping", value: null }) }, 0);
  await useCode("EID20");
  await waitFor(() => expect(totals()).toEqual(["500 EGP", "Free shipping", "500 EGP"]));
  expect(screen.queryByRole("progressbar")).toBeNull();
});

const ends = "Check the total, then place the order again.";
it.each([
  ["COUPON_CHANGED", "The discount changed."],
  ["COUPON_INVALID", "This code isn't valid."],
  ["COUPON_NOT_STARTED", "This code hasn't started yet."],
  ["COUPON_EXPIRED", "This code has expired."],
  ["COUPON_USED_UP", "This code has been fully used."],
  ["COUPON_NOT_APPLICABLE", "This code doesn't apply to items in your bag."],
  ["COUPON_MIN_SUBTOTAL", "Add 200 EGP to use this code."],
  ["COUPON_MIN_ITEMS", "Add 200 more pieces to use this code."],
  ["COUPON_DELIVERY_FREE", "Shipping is already free."],
  ["COUPON_NOT_FOR_YOU", "This code isn't available for your account."],
  ["COUPON_FIRST_ORDER_ONLY", "This code is for first orders only."],
  ["COUPON_CUSTOMER_LIMIT", "You've used this offer as often as allowed."],
])(
  "explains a discount that is gone when she orders, with the new total: %s",
  async (code, why) => {
    quoteIs(discounted);
    await open();
    await isReady();
    quoteIs(bag);
    page.refuse(409, { code, remaining: 200 });
    await place();
    expect(await message()).toHaveTextContent(`${why} ${ends}`);
    expect(await message()).toHaveFocus();
    expect(totals()).toEqual(["500 EGP", "50 EGP", "550 EGP"]);
    expect(screen.getByText("Discount changed: 0 EGP, it was 100 EGP")).toBeVisible();
    expect(screen.getByText("Total changed: 550 EGP, it was 450 EGP")).toBeVisible();
    expect(replace).not.toHaveBeenCalled();
  },
);

it("says it in Arabic too", async () => {
  quoteIs(discounted);
  await open({ locale: "ar" });
  const button = screen.getByRole("button", { name: "تأكيد الطلب" });
  await waitFor(() => expect(button).not.toHaveAttribute("aria-busy", "true"));
  quoteIs(bag);
  page.refuse(409, { code: "COUPON_EXPIRED" });
  await userEvent.click(button);
  expect(await message()).toHaveTextContent("انتهت صلاحية الكود. راجعي الإجمالي ثم أكّدي مرة أخرى.");
  expect(screen.getByText("تغيّر الخصم: ٠ ج.م بدلًا من ١٠٠ ج.م")).toBeVisible();
});

it("reads the quote again when she closes the bag over the page", async () => {
  await open();
  await isReady();
  quoteIs(dearer);
  page.refuse(409, { code: "PRICE_CHANGED" });
  await place();
  await message();

  quoteIs(discounted);
  act(() => bagClosed());
  await waitFor(() => expect(totals()).toEqual(["500 EGP", "−100 EGP", "50 EGP", "450 EGP"]));
  // What was said was about the bag before.
  expect(messageNow()).toBeNull();
  expect(screen.queryByText(/^Total changed/)).toBeNull();
});

it("says so when the quote cannot be read after she closes the bag", async () => {
  await open();
  await isReady();
  page.refuse(429, { code: "RATE_LIMITED" });
  act(() => bagClosed());
  expect(await message()).toHaveTextContent(en.storefront.checkout.failed);
});
