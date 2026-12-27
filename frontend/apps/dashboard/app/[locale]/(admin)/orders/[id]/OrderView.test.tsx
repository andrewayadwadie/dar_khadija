import { fireEvent, screen, within } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { showOrders } from "../test-providers";
import { OrderView } from "./OrderView";

const order = {
  id: 7,
  number: "DK-261223-0042",
  status: "Pending",
  placedAt: "2026-12-23T10:00:00Z",
  allowedStatuses: ["Confirmed", "Cancelled"],
  version: "one",
  canCorrectDelivery: true,
  customer: { id: 5, name: "سلمى", phone: "+201001234567", isBlocked: false },
  delivery: {
    recipientName: "مريم",
    recipientPhone: "+201201234567",
    hasOtherRecipient: true,
    governorateId: 1,
    governorateNameAr: "القاهرة",
    governorateNameEn: "Cairo",
    city: "مدينة نصر",
    street: "شارع الطيران",
    building: "12",
    floor: "3",
    apartment: "5",
  },
  items: [
    {
      id: 1,
      productNameAr: "فستان",
      productNameEn: "Dress",
      sku: "DK-01",
      quantity: 1,
      unitPrice: 300,
      lineTotal: 300,
      discount: 0,
    },
    {
      id: 2,
      productNameAr: "عباية",
      productNameEn: "Abaya",
      sku: "DK-02",
      quantity: 1,
      unitPrice: 200,
      lineTotal: 200,
      discount: 0,
    },
  ],
  subtotal: 500,
  discount: 0,
  shippingFee: 50,
  shippingDiscount: 0,
  coupon: null,
  total: 550,
  amountToCollect: 550,
  history: [{ id: 1, kind: "Placed", toStatus: "Pending", createdAt: "2026-12-23T10:00:00Z" }],
};

function open({ changes = {}, canWrite = true, conflict = false } = {}) {
  const write = vi.fn();
  const current = { ...order, ...changes };
  showOrders(<OrderView id={7} />, async (request) => {
    const path = new URL(request.url).pathname;
    if (path.endsWith("/auth/me"))
      return Response.json({
        id: 1,
        permissions: canWrite ? ["orders.read", "orders.write"] : ["orders.read"],
      });
    if (path.endsWith("/governorates"))
      return Response.json([
        { id: 1, name: "القاهرة" },
        { id: 2, name: "الجيزة" },
      ]);
    if (path.endsWith("/delivery-quote")) return Response.json({ shippingFee: 70, total: 570 });
    if (request.method === "GET" && path.endsWith("/7")) return Response.json(current);
    const body = await request.json();
    write(path, body);
    return conflict
      ? Response.json({ code: "CONCURRENCY_CONFLICT", status: 409 }, { status: 409 })
      : Response.json({ ...current, status: body.status ?? current.status, version: "two" });
  });
  return write;
}

it("offers only the next allowed status, isolates private notes and offers both contacts", async () => {
  open();
  const confirm = await screen.findByRole("button", { name: "تأكيد الطلب" });
  expect(screen.queryByRole("button", { name: "تجهيز الطلب" })).toBeNull();
  expect(confirm.className).toContain("bg-primary");
  expect(screen.getByRole("link", { name: "طباعة الفاتورة" })).toHaveAttribute(
    "href",
    "/ar/print/orders/7/invoice",
  );
  expect(screen.getByRole("link", { name: "طباعة بطاقة الشحن" })).toHaveAttribute(
    "target",
    "_blank",
  );
  expect(document.querySelectorAll("button.bg-primary")).toHaveLength(1);
  expect(screen.getByText("DK-261223-0042").closest("bdi")).toHaveAttribute("dir", "ltr");
  const street = screen.getByText("شارع الطيران");
  expect(street.closest("bdi")).not.toBeNull();
  expect(street.closest("p")).toHaveTextContent(
    "القاهرة، مدينة نصر، شارع الطيران، عمارة 12، الدور 3، شقة 5",
  );
  expect(screen.getByRole("link", { name: "واتساب العميلة" })).toHaveAttribute(
    "href",
    "https://wa.me/201001234567",
  );
  expect(screen.getByRole("link", { name: "واتساب المستلمة" })).toHaveAttribute(
    "href",
    "https://wa.me/201201234567",
  );
  fireEvent.click(confirm);
  expect(
    within(screen.getByRole("dialog")).getByText("تظهر هذه الملاحظة في لوحة الإدارة فقط"),
  ).toBeVisible();
});

it("asks for a cancellation reason, and offers a reload if the order changed", async () => {
  const write = open({ conflict: true });
  fireEvent.click(await screen.findByRole("button", { name: "إجراءات الطلب" }));
  fireEvent.click(screen.getByText("إلغاء الطلب", { selector: "button" }));
  const dialog = within(screen.getByRole("dialog"));
  expect(dialog.getByRole("button", { name: "إلغاء الطلب" })).toBeDisabled();
  fireEvent.change(dialog.getByRole("combobox"), { target: { value: "NoAnswer" } });
  fireEvent.click(dialog.getByRole("button", { name: "إلغاء الطلب" }));
  expect(await screen.findByRole("button", { name: "إعادة تحميل الطلب" })).toBeVisible();
  expect(write).toHaveBeenCalledWith(
    "/api/v1/admin/orders/7/status",
    expect.objectContaining({
      status: "Cancelled",
      cancelReason: "NoAnswer",
      version: "one",
    }),
  );
});

it("previews a partial return and lets staff choose whether to restock", async () => {
  const write = open({
    changes: { status: "Shipped", allowedStatuses: ["Delivered"], canCorrectDelivery: false },
  });
  fireEvent.click(await screen.findByRole("button", { name: "إجراءات الطلب" }));
  fireEvent.click(screen.getByText("إرجاع قطع", { selector: "button" }));
  const dialog = within(screen.getByRole("dialog"));
  fireEvent.click(dialog.getByRole("checkbox", { name: /فستان/ }));
  expect(dialog.getByText(/٢٥٠/)).toBeVisible();
  fireEvent.click(dialog.getByRole("checkbox", { name: "إعادة للمخزون" }));
  fireEvent.click(dialog.getByRole("button", { name: "تأكيد الإرجاع" }));
  await vi.waitFor(() =>
    expect(write).toHaveBeenCalledWith(
      "/api/v1/admin/orders/7/returns",
      expect.objectContaining({ lines: [{ itemId: 1, restock: true }], version: "one" }),
    ),
  );
});

it("previews the new shipping fee and total before submitting a correction", async () => {
  const write = open();
  fireEvent.click(await screen.findByRole("button", { name: "تصحيح بيانات التوصيل" }));
  const drawer = within(screen.getByRole("dialog"));
  await drawer.findByRole("option", { name: "الجيزة" });
  fireEvent.change(drawer.getByRole("combobox", { name: "المحافظة" }), { target: { value: "2" } });
  expect(await drawer.findByText(/٥٧٠/)).toBeVisible();
  expect(drawer.getByText(/^٧٠/)).toBeVisible();
  expect(write).not.toHaveBeenCalled();
  const form = drawer.getByRole("button", { name: "حفظ التصحيح" }).closest("form");
  if (!form) throw new Error("The correction drawer must have a form");
  fireEvent.submit(form);
  await vi.waitFor(() =>
    expect(write).toHaveBeenCalledWith(
      "/api/v1/admin/orders/7/delivery",
      expect.objectContaining({
        address: expect.objectContaining({ governorateId: 2 }),
        seenTotal: 570,
        version: "one",
      }),
    ),
  );
});

it("leads from her name to her page, and says when she is blocked", async () => {
  open({ changes: { customer: { ...order.customer, isBlocked: true } } });
  const name = await screen.findByRole("link", { name: "سلمى" });
  expect(name).toHaveAttribute("href", "/ar/customers/5");
  expect(within(name.closest("section") as HTMLElement).getByText("محظورة")).toBeVisible();
});

it("says nothing of a block that is not there", async () => {
  open();
  await screen.findByRole("link", { name: "سلمى" });
  expect(screen.queryByText("محظورة")).not.toBeInTheDocument();
});

it("hides write controls and contacts when the customer was erased", async () => {
  open({
    canWrite: false,
    changes: { customer: null, delivery: null, erasedAt: "2026-12-24T10:00:00Z" },
  });
  expect(await screen.findByText("عميلة محذوفة")).toBeVisible();
  expect(screen.queryByRole("button", { name: "تأكيد الطلب" })).toBeNull();
  expect(screen.queryByRole("button", { name: "تصحيح بيانات التوصيل" })).toBeNull();
  expect(screen.queryByRole("link", { name: /واتساب/ })).toBeNull();
});

/** The example of the spec: 20% off a dress of 600 and an abaya of 900. */
const [dress, abaya] = order.items;
const discounted = {
  items: [
    { ...dress, unitPrice: 600, lineTotal: 600, discount: 120 },
    { ...abaya, unitPrice: 900, lineTotal: 900, discount: 180 },
  ],
  subtotal: 1500,
  discount: 300,
  coupon: { id: 3, code: "EID20", type: "Percentage", value: 20 },
  total: 1250,
  amountToCollect: 1250,
};
const totals = async () => {
  const card = within(await screen.findByRole("region", { name: "إجماليات الطلب" }));
  const amounts = card.getAllByRole("definition").map((amount) => amount.textContent);
  return card.getAllByRole("term").map((label, index) => [label.textContent, amounts[index]]);
};

it("shows the discount with its code, and each line's share under its price", async () => {
  open({ changes: discounted });
  expect(await totals()).toEqual([
    ["المجموع الفرعي", "١٬٥٠٠ ج.م"],
    ["الخصم (EID20)", "−٣٠٠ ج.م"],
    ["رسوم التوصيل", "٥٠ ج.م"],
    ["الإجمالي", "١٬٢٥٠ ج.م"],
    ["المبلغ المطلوب تحصيله", "١٬٢٥٠ ج.م"],
  ]);
  expect(screen.getByText("EID20")).toHaveAttribute("dir", "ltr");
  const shares = screen.getAllByText(/^الخصم −/).map((share) => share.textContent);
  expect(shares).toEqual(["الخصم −١٢٠ ج.م", "الخصم −١٨٠ ج.م"]);
});

it("shows no discount on an order without a coupon", async () => {
  open();
  expect((await totals()).map(([label]) => label)).toEqual([
    "المجموع الفرعي",
    "رسوم التوصيل",
    "الإجمالي",
    "المبلغ المطلوب تحصيله",
  ]);
  expect(screen.queryByText(/الخصم/)).toBeNull();
});

it("names the code that paid the delivery", async () => {
  open({
    changes: {
      shippingFee: 0,
      shippingDiscount: 50,
      coupon: { id: 4, code: "SHIP-FREE", type: "FreeShipping", value: null },
      total: 500,
      amountToCollect: 500,
    },
  });
  expect(await totals()).toContainEqual(["رسوم التوصيل (SHIP-FREE)", "٠ ج.م"]);
});

it("takes only what she paid for a returned line off the amount to collect", async () => {
  open({
    changes: { ...discounted, status: "Shipped", allowedStatuses: ["Delivered"] },
  });
  fireEvent.click(await screen.findByRole("button", { name: "إجراءات الطلب" }));
  fireEvent.click(screen.getByText("إرجاع قطع", { selector: "button" }));
  const dialog = within(screen.getByRole("dialog"));
  // 1,250 less 480 for the dress, not less its 600.
  fireEvent.click(dialog.getByRole("checkbox", { name: /فستان/ }));
  expect(dialog.getByText(/^٧٧٠/)).toBeVisible();
  // With everything back there is nothing to collect, not even the delivery.
  fireEvent.click(dialog.getByRole("checkbox", { name: /عباية/ }));
  expect(dialog.getByText(/^٠/)).toBeVisible();
});
