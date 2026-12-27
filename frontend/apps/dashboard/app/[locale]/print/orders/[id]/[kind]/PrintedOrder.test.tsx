import { act, screen, waitFor } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { showOrders } from "../../../../(admin)/orders/test-providers";
import PrintPage from "./page";
import { PrintedOrder } from "./PrintedOrder";

const fixture = {
  number: "DK-261223-0042",
  status: "Delivered",
  placedAt: "2026-12-23T10:00:00Z",
  customer: { id: 5, name: "سلمى", phone: "+201001234567", isBlocked: false },
  delivery: {
    recipientName: "مريم",
    hasOtherRecipient: true,
    recipientPhone: "+201201234567",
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
      returnedAt: "2026-12-25T10:00:00Z",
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
  amountToCollect: 250,
  qrCode: "data:image/png;base64,AAAA",
};

function open(kind: "invoice" | "slip", { allowed = true, changes = {} } = {}) {
  const print = vi.spyOn(window, "print").mockImplementation(() => {});
  const request = vi.fn(async (call: Request) => {
    if (new URL(call.url).pathname.endsWith("/auth/me")) {
      return Response.json({ id: 1, permissions: allowed ? ["orders.read"] : [] });
    }
    return Response.json({ order: { ...fixture, ...changes }, qrCode: fixture.qrCode });
  });
  showOrders(<PrintedOrder id={7} kind={kind} />, request);
  return { print, request };
}

function delayed() {
  let resolve!: () => void;
  const promise = new Promise<void>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

it("renders the Arabic invoice in light mode and waits for fonts, logo and QR before printing once", async () => {
  document.documentElement.dataset.theme = "dark";
  const fonts = delayed();
  const logo = delayed();
  const qr = delayed();
  Object.defineProperty(document, "fonts", { value: { ready: fonts.promise }, configurable: true });
  Object.defineProperty(HTMLImageElement.prototype, "decode", {
    value: function (this: HTMLImageElement) {
      return this.src.startsWith("data:image/png") ? qr.promise : logo.promise;
    },
    configurable: true,
  });
  const { print } = open("invoice");
  const heading = await screen.findByRole("heading", { name: "فاتورة" });
  const sheet = heading.closest("main");
  expect(sheet).toHaveAttribute("dir", "rtl");
  expect(sheet).toHaveAttribute("lang", "ar");
  expect(sheet).toHaveAttribute("data-theme", "light");
  expect(screen.getByText("فستان")).toBeVisible();
  expect(screen.getByText("مرتجعة")).toBeVisible();
  expect(screen.getByText("DK-261223-0042")).toHaveAttribute("dir", "ltr");
  expect(print).not.toHaveBeenCalled();
  await act(async () => {
    fonts.resolve();
    logo.resolve();
  });
  expect(print).not.toHaveBeenCalled();
  await act(async () => qr.resolve());
  await waitFor(() => expect(print).toHaveBeenCalledTimes(1));
  delete document.documentElement.dataset.theme;
});

it("puts the other recipient, delivery details and payable amount on the A6 slip", async () => {
  open("slip");
  const heading = await screen.findByRole("heading", { name: "بطاقة الشحن" });
  expect(heading.closest("main")).toHaveAttribute("data-paper", "slip");
  expect(screen.getByText("مريم")).toBeVisible();
  expect(screen.getByText("+201201234567")).toHaveAttribute("dir", "ltr");
  expect(screen.getByText("شارع الطيران").closest("p")).toHaveTextContent(
    "القاهرة، مدينة نصر، شارع الطيران، عمارة 12، الدور 3، شقة 5",
  );
  expect(screen.getByText(/٢٥٠/)).toBeVisible();
  expect(screen.queryByText("فستان")).toBeNull();
});

const discounted = {
  items: fixture.items.map((item) => ({ ...item, discount: item.lineTotal / 5 })),
  discount: 100,
  coupon: { id: 3, code: "EID20", type: "Percentage", value: 20 },
  total: 450,
  amountToCollect: 210,
};
const amounts = () => {
  const values = screen.getAllByRole("definition").map((amount) => amount.textContent);
  return screen.getAllByRole("term").map((label, index) => [label.textContent, values[index]]);
};

it("prints the discount with its code on the invoice", async () => {
  open("invoice", { changes: discounted });
  await screen.findByRole("heading", { name: "فاتورة" });
  expect(amounts()).toEqual([
    ["المجموع الفرعي", "٥٠٠ ج.م"],
    ["الخصم (EID20)", "−١٠٠ ج.م"],
    ["رسوم التوصيل", "٥٠ ج.م"],
    ["الإجمالي", "٤٥٠ ج.م"],
    ["المبلغ المطلوب تحصيله", "٢١٠ ج.م"],
  ]);
  expect(screen.getByText("EID20")).toHaveAttribute("dir", "ltr");
});

it("prints only the lower amount on the slip", async () => {
  open("slip", { changes: discounted });
  await screen.findByRole("heading", { name: "بطاقة الشحن" });
  expect(amounts()).toEqual([["المبلغ المطلوب تحصيله", "٢١٠ ج.م"]]);
  expect(screen.queryByText(/EID20/)).toBeNull();
});

it("checks read permission before requesting or displaying the order", async () => {
  const { request, print } = open("invoice", { allowed: false });
  expect(
    await screen.findByRole("heading", { name: "ليس لديك صلاحية لفتح هذه الصفحة" }),
  ).toBeVisible();
  expect(request).toHaveBeenCalledTimes(1);
  expect(screen.queryByText("DK-261223-0042")).toBeNull();
  expect(print).not.toHaveBeenCalled();
});

it("returns not found for an unknown print kind", async () => {
  await expect(
    PrintPage({
      params: Promise.resolve({ locale: "ar", id: "7", kind: "other" }),
      searchParams: Promise.resolve({}),
    }),
  ).rejects.toMatchObject({ digest: "NEXT_HTTP_ERROR_FALLBACK;404" });
});
