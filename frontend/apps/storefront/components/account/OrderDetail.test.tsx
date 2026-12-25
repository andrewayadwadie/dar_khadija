import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeAll, beforeEach, expect, it } from "vitest";
import { accountPage, press } from "./accountPage";
import { OrderDetail } from "./OrderDetail";

const NUMBER = "DK-261223-0007";
const at = (hour: number) => `2026-12-23T${String(hour).padStart(2, "0")}:00:00Z`;
const dress = {
  variantId: 11,
  name: "Evening dress",
  color: "Red",
  size: "M",
  imageUrl: "https://cdn.test/dress.webp",
  unitPrice: 300,
  quantity: 1,
  lineTotal: 300,
  discount: 0,
  returned: false,
};
const scarf = {
  ...dress,
  variantId: 12,
  name: "Silk scarf",
  color: null,
  size: null,
  imageUrl: null,
  unitPrice: 100,
  quantity: 2,
  lineTotal: 200,
};
const pending = {
  orderNumber: NUMBER,
  status: "Pending",
  placedAt: at(10),
  items: [dress, scarf],
  delivery: {
    recipientName: "سارة حسن",
    recipientPhone: "+201234567890",
    governorate: "Cairo",
    city: "Nasr City",
    area: null,
    street: "Tayaran Street",
    building: "12",
    floor: null,
    apartment: "9",
    landmark: null,
    extraPhone: "+201198765432",
  },
  itemsCount: 3,
  subtotal: 500,
  discount: 0,
  couponCode: null,
  freeShippingByCoupon: false,
  shippingFee: 50,
  total: 550,
  amountToCollect: 550,
  note: "Ring twice",
  timeline: [{ status: "Pending", at: at(10) }],
  canCancel: true,
  toRate: [] as object[],
};
const confirmed = {
  ...pending,
  status: "Confirmed",
  timeline: [...pending.timeline, { status: "Confirmed", at: at(12) }],
  canCancel: false,
};
const delivered = {
  ...confirmed,
  status: "Delivered",
  timeline: [
    ...confirmed.timeline,
    { status: "Preparing", at: at(13) },
    { status: "Shipped", at: at(14) },
    { status: "Delivered", at: at(15) },
  ],
};
const cancelled = {
  ...pending,
  status: "Cancelled",
  amountToCollect: 0,
  timeline: [...pending.timeline, { status: "Cancelled", at: at(11) }],
  canCancel: false,
};

// jsdom has no dialogs. In a browser the native ones also keep and return the focus.
beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
});

let page: ReturnType<typeof accountPage>;
beforeEach(() => {
  page = accountPage();
});
const open = async (order: object, whatsApp: string | null = "+201000000000") => {
  page.reply(order);
  page.open(<OrderDetail locale="en" number={NUMBER} whatsApp={whatsApp} />);
  await screen.findByRole("list", { name: "Order status" });
};
const steps = () =>
  within(screen.getByRole("list", { name: "Order status" }))
    .getAllByRole("listitem")
    .map((step) => step.textContent);
const summary = (role: "term" | "definition") =>
  within(screen.getByRole("region", { name: "Order summary" }))
    .getAllByRole(role)
    .map((part) => part.textContent);
const terms = () => summary("term");
const totals = () => summary("definition");
const chooseReason = (reason: string) =>
  userEvent.selectOptions(
    screen.getByRole("combobox", { name: "Why are you cancelling?" }),
    reason,
  );

it("shows how far the order is, with the time in Cairo and what is still to come", async () => {
  await open(confirmed);
  expect(steps()).toEqual([
    "Pending23 December 2026, 12:00 pm",
    "Confirmed23 December 2026, 2:00 pm",
    "PreparingNot yet",
    "Out for deliveryNot yet",
    "DeliveredNot yet",
  ]);
});

it("shows the pieces, where they go, and the totals", async () => {
  await open(pending);
  expect(screen.getByRole("heading", { name: "Evening dress" })).toBeVisible();
  expect(screen.getByText("Red, M")).toBeVisible();
  expect(screen.getByText("سارة حسن").tagName).toBe("BDI");
  expect(screen.getByText("+20 12 3456 7890")).toHaveAttribute("dir", "ltr");
  expect(screen.getByText("Tayaran Street").tagName).toBe("BDI");
  expect(screen.getByText("Ring twice")).toBeVisible();
  expect(totals()).toEqual(["500 EGP", "50 EGP", "550 EGP"]);
  expect(screen.getByText("You pay 550 EGP in cash when it arrives.")).toBeVisible();
});

it("takes a returned line off what she pays", async () => {
  await open({ ...delivered, items: [dress, { ...scarf, returned: true }], amountToCollect: 350 });
  expect(screen.getByText("Returned")).toBeVisible();
  expect(totals()).toEqual(["500 EGP", "50 EGP", "−200 EGP", "350 EGP"]);
  expect(screen.getByText("Total after the return")).toBeVisible();
  expect(screen.queryByText(/in cash when it arrives/)).toBeNull();
});

const discounted = {
  ...delivered,
  items: [
    { ...dress, discount: 60 },
    { ...scarf, discount: 40 },
  ],
  discount: 100,
  couponCode: "EID20",
  total: 450,
  amountToCollect: 450,
};

it("shows the discount of her code in the totals", async () => {
  await open(discounted);
  expect(terms()).toEqual(["Subtotal", "Discount (EID20)", "Shipping", "Total"]);
  expect(totals()).toEqual(["500 EGP", "−100 EGP", "50 EGP", "450 EGP"]);
});

it("takes only what she paid for a returned line off, not its price before the discount", async () => {
  const [first, second] = discounted.items;
  await open({
    ...discounted,
    items: [first, { ...second, returned: true }],
    amountToCollect: 290,
  });
  expect(totals()).toEqual(["500 EGP", "−100 EGP", "50 EGP", "−160 EGP", "290 EGP"]);
});

it("names the code that paid the delivery", async () => {
  await open({
    ...pending,
    couponCode: "EID20",
    freeShippingByCoupon: true,
    shippingFee: 0,
    total: 500,
    amountToCollect: 500,
  });
  expect(terms()).toEqual(["Subtotal", "Shipping (EID20)", "Total"]);
  expect(totals()).toEqual(["500 EGP", "Free", "500 EGP"]);
});

it("ends the steps where a cancelled order ended, with nothing to pay", async () => {
  await open(cancelled);
  expect(steps()).toEqual([
    "Pending23 December 2026, 12:00 pm",
    "Cancelled23 December 2026, 1:00 pm",
  ]);
  expect(totals()).toEqual(["500 EGP", "50 EGP", "550 EGP"]);
  expect(screen.getByText("There is nothing to pay for this order.")).toBeVisible();
});

it("cancels only after she has chosen a reason", async () => {
  await open(pending);
  await press("Cancel order");
  await press("Cancel the order");
  expect(screen.getByRole("combobox", { name: "Why are you cancelling?" })).toBeInvalid();
  expect(page.network).toHaveBeenCalledTimes(1);

  await chooseReason("It takes too long");
  page.reply(cancelled);
  await press("Cancel the order");

  await waitFor(() => expect(steps()).toHaveLength(2));
  expect(await page.sent()).toEqual({
    call: `POST /api/v1/me/orders/${NUMBER}/cancel`,
    body: { reason: "TakesTooLong" },
  });
  expect(screen.queryByRole("button", { name: "Cancel order" })).toBeNull();
  expect(screen.getByText("Your order is cancelled")).toBeVisible();
  // What she pressed is gone.
  await waitFor(() => expect(screen.getByRole("heading", { name: "Order status" })).toHaveFocus());
});

it("keeps the order when she closes the question", async () => {
  await open(pending);
  await press("Cancel order");
  await press("Keep the order");
  expect(page.network).toHaveBeenCalledTimes(1);
  expect(screen.getByRole("button", { name: "Cancel order" })).toBeVisible();
});

it("says that the shop was faster, and shows the status as it is now", async () => {
  await open(pending);
  await press("Cancel order");
  await chooseReason("I changed my mind");
  page.refuse(409, { code: "ORDER_NOT_CANCELLABLE" });
  page.reply(confirmed);
  await press("Cancel the order");
  expect(await screen.findByText(/can no longer be cancelled here/)).toBeVisible();
  await waitFor(() => expect(steps()[1]).toMatch(/^Confirmed23/));
  expect(screen.queryByRole("button", { name: "Cancel order" })).toBeNull();
});

it("lets her try again when cancelling failed", async () => {
  await open(pending);
  await press("Cancel order");
  await chooseReason("Another reason");
  page.refuse(500, { code: "UNEXPECTED" });
  await press("Cancel the order");
  expect(await screen.findByText(/We couldn’t cancel the order/)).toBeVisible();
  expect(screen.getByRole("button", { name: "Cancel the order" })).toBeEnabled();
});

it("leads to WhatsApp with the order number once it is confirmed", async () => {
  await open(confirmed);
  expect(screen.queryByRole("button", { name: "Cancel order" })).toBeNull();
  const link = screen.getByRole("link", { name: "Ask about it on WhatsApp" });
  const { origin, pathname, searchParams } = new URL(link.getAttribute("href") ?? "");
  expect(origin + pathname).toBe("https://wa.me/201000000000");
  expect(searchParams.get("text")).toBe(`Hello, I’m asking about my order ${NUMBER}`);
});

it("leaves the link out while she can still cancel", async () => {
  await open(pending);
  expect(screen.queryByRole("link", { name: /WhatsApp/ })).toBeNull();
});

it("leaves the link out when the shop has no WhatsApp number", async () => {
  await open(confirmed, null);
  expect(screen.queryByRole("link", { name: /WhatsApp/ })).toBeNull();
});

it("reads the order again when she comes back to the tab", async () => {
  await open(pending);
  page.reply(confirmed);
  window.dispatchEvent(new Event("visibilitychange"));
  await waitFor(() => expect(steps()[1]).toMatch(/^Confirmed23/));
});

it("says when there is no such order of hers", async () => {
  page.refuse(404, { code: "ORDER_NOT_FOUND" });
  page.open(<OrderDetail locale="en" number="DK-1" whatsApp={null} />);
  expect(await screen.findByRole("heading", { name: "We couldn’t find this order" })).toBeVisible();
  expect(screen.getByRole("link", { name: "My orders" })).toHaveAttribute(
    "href",
    "/en/account/orders",
  );
});

it("asks her to rate what she kept, once the order was delivered", async () => {
  await open({
    ...delivered,
    toRate: [
      { productId: 7, slug: "evening-dress", name: "Evening dress", imageUrl: null, rating: null },
    ],
  });

  expect(
    screen.getAllByRole("heading", { level: 2 }).map((heading) => heading.textContent),
  ).toEqual(["Order status", "Your pieces", "Rate what you bought", "Delivery"]);
  expect(screen.getByRole("link", { name: "Rate Evening dress" })).toHaveAttribute(
    "href",
    "/en/p/evening-dress#rate",
  );
});

it("asks nothing while there is nothing to rate", async () => {
  await open(delivered);

  expect(screen.queryByRole("heading", { name: "Rate what you bought" })).toBeNull();
});
