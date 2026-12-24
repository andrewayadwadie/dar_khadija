import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, it, vi } from "vitest";
import { accountPage, press } from "../account/accountPage";
import { OrderPlaced } from "./OrderPlaced";

const NUMBER = "DK-261223-0007";
const order = {
  orderNumber: NUMBER,
  status: "Pending",
  placedAt: "2026-12-23T10:00:00Z",
  items: [],
  delivery: { governorate: "Cairo" },
  itemsCount: 3,
  subtotal: 500,
  discount: 0,
  couponCode: null,
  freeShippingByCoupon: false,
  shippingFee: 50,
  total: 550,
  amountToCollect: 550,
  note: null,
  timeline: [],
  canCancel: true,
};

let page: ReturnType<typeof accountPage>;
beforeEach(() => {
  page = accountPage();
});
const open = (locale: "ar" | "en" = "en") =>
  page.open(<OrderPlaced locale={locale} number={NUMBER} />, locale);

it("reads the order again, so a reload shows the same", async () => {
  page.reply(order);
  open();
  expect(
    await screen.findByRole("heading", { level: 1, name: "Thank you, we have your order" }),
  ).toBeVisible();
  expect((await page.sent()).call).toBe(`GET /api/v1/me/orders/${NUMBER}`);
  expect(screen.getByText(NUMBER)).toHaveAttribute("dir", "ltr");
  expect(screen.getByText("You pay 550 EGP in cash when it arrives.")).toBeVisible();
  expect(screen.getByText(/send it to/)).toHaveTextContent("Cairo");
  const summary = within(screen.getByRole("region", { name: "Order summary" }));
  expect(summary.getAllByRole("definition").map((value) => value.textContent)).toEqual([
    "500 EGP",
    "50 EGP",
    "550 EGP",
  ]);
  expect(screen.getByRole("link", { name: "Track order" })).toHaveAttribute(
    "href",
    `/en/account/orders/${NUMBER}`,
  );
});

it("shows the discount with its code, and what she pays after it", async () => {
  page.reply({ ...order, discount: 100, couponCode: "EID20", total: 450, amountToCollect: 450 });
  open("ar");
  const summary = within(await screen.findByRole("region", { name: "ملخص الطلب" }));
  const texts = (role: string) => summary.getAllByRole(role).map((one) => one.textContent);
  expect(texts("term")).toEqual(["المجموع الفرعي", "الخصم (EID20)", "الشحن", "الإجمالي"]);
  expect(texts("definition")).toEqual(["٥٠٠ ج.م", "−١٠٠ ج.م", "٥٠ ج.م", "٤٥٠ ج.م"]);
  expect(summary.getByText("EID20")).toHaveAttribute("dir", "ltr");
  expect(screen.getByText(/٤٥٠ ج\.م نقداً/)).toBeVisible();
});

it("says that delivery was free", async () => {
  page.reply({ ...order, shippingFee: 0, total: 500, amountToCollect: 500 });
  open();
  const summary = within(await screen.findByRole("region", { name: "Order summary" }));
  expect(summary.getByText("Free")).toBeVisible();
});

it("copies the number and says so", async () => {
  page.reply(order);
  open();
  const user = userEvent.setup();
  await user.click(await screen.findByRole("button", { name: "Copy the order number" }));
  await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("Order number copied"));
  expect(await navigator.clipboard.readText()).toBe(NUMBER);
});

it("does not say thank you for an order that is not hers", async () => {
  page.refuse(404, { code: "ORDER_NOT_FOUND" });
  open();
  expect(await screen.findByRole("heading", { name: "We couldn’t find this order" })).toBeVisible();
  expect(screen.queryByText(/Thank you/)).toBeNull();
  expect(screen.getByRole("link", { name: "My orders" })).toHaveAttribute(
    "href",
    "/en/account/orders",
  );
});

it("offers a retry when the order cannot be read", async () => {
  page.refuse(400, { code: "BAD_REQUEST" });
  open();
  expect(await screen.findByRole("alert")).toHaveTextContent("We couldn’t load your order.");
  page.reply(order);
  await press("Try again");
  await waitFor(() => expect(screen.getByText(NUMBER)).toBeVisible());
});

it("speaks Arabic and keeps the number left to right", async () => {
  vi.stubGlobal("matchMedia", undefined);
  page.reply(order);
  open("ar");
  expect(await screen.findByRole("heading", { name: "شكراً لكِ، وصلنا طلبكِ" })).toBeVisible();
  expect(screen.getByText("تدفعين ٥٥٠ ج.م نقداً عند الاستلام.")).toBeVisible();
  expect(screen.getByText(NUMBER)).toHaveAttribute("dir", "ltr");
  vi.unstubAllGlobals();
});
