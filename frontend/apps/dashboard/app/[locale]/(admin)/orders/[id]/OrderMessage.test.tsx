import { formatShortDate, formatTime } from "@dar-khadija/i18n";
import { fireEvent, screen, within } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { showOrders } from "../test-providers";
import { OrderView } from "./OrderView";

const at = "2026-12-24T11:23:00Z";
const placed = { type: "Placed", at, state: "Sent", canResend: false };
const failed = { ...placed, state: "Failed", failure: "NoWhatsApp", canResend: true };

function open(notifications: object[], { refusal = "", canWrite = true } = {}) {
  const order = {
    id: 7,
    number: "DK-261223-0042",
    status: "Preparing",
    items: [],
    allowedStatuses: [],
    subtotal: 300,
    shippingFee: 50,
    amountToCollect: 350,
    discount: 0,
    shippingDiscount: 0,
    total: 350,
    customer: { id: 5, name: "سلمى", phone: "+201001234567" },
    history: [
      { id: 1, kind: "Placed", toStatus: "Pending", createdAt: at },
      { id: 2, kind: "StatusChanged", toStatus: "Confirmed", createdAt: at },
      { id: 3, kind: "StatusChanged", toStatus: "Preparing", createdAt: at },
    ],
    notifications,
  };
  const read = vi.fn();
  const resend = vi.fn();
  showOrders(<OrderView id={7} />, async (request) => {
    if (request.url.endsWith("/auth/me"))
      return Response.json({ permissions: canWrite ? ["orders.write"] : [] });
    if (request.method === "GET") {
      read();
      return Response.json(
        read.mock.calls.length > 1 ? { ...order, notifications: [placed] } : order,
      );
    }
    resend(request.method, new URL(request.url).pathname);
    return refusal
      ? Response.json(
          { code: refusal, status: refusal.endsWith("FOUND") ? 404 : 409 },
          { status: refusal.endsWith("FOUND") ? 404 : 409 },
        )
      : Response.json({ ...order, notifications: [{ ...placed, state: "Waiting" }] });
  });
  return { read, resend };
}

it.each([
  ["Waiting", "في انتظار الإرسال"],
  ["Sending", "جارٍ الإرسال"],
  ["Sent", "أُرسلت"],
  ["Arrived", "وصلت"],
  ["Failed", "لم تصل"],
  ["Outdated", "لم تعد مطلوبة"],
])("shows %s under just the matching step", async (state, label) => {
  open([{ ...placed, state }]);
  const line = await screen.findByText("رسالة واتساب");
  const row = line.closest("li");
  if (!row) throw new Error("Expected a history step");
  const step = within(row);
  expect(step.getByText("تم إرسال الطلب")).toBeVisible();
  expect(step.getByText(label)).toBeVisible();
  expect(line.parentElement).toHaveTextContent(formatShortDate(at, "ar"));
  expect(line.parentElement).toHaveTextContent(formatTime(at, "ar"));
});

it("calls the account holder and queues the failed message once", async () => {
  const { resend } = open([failed]);
  expect(await screen.findByText("لم تصل إلى العميلة رسالة «تم إرسال الطلب»")).toBeVisible();
  expect(screen.getByText(/لا يوجد واتساب/)).toBeVisible();
  expect(screen.getByRole("link", { name: "اتصال" })).toHaveAttribute("href", "tel:+201001234567");
  fireEvent.click(screen.getByRole("button", { name: "إعادة الإرسال" }));
  expect(await screen.findByText("في انتظار الإرسال")).toBeVisible();
  expect(resend).toHaveBeenCalledExactlyOnceWith(
    "POST",
    "/api/v1/admin/orders/7/notifications/Placed/resend",
  );
  expect(screen.queryByText("إعادة الإرسال")).toBeNull();
});

it("keeps old orders without notifications free of message lines", async () => {
  open([]);
  expect(await screen.findByText("تم إرسال الطلب")).toBeVisible();
  expect(screen.queryByText("رسالة واتساب")).toBeNull();
});

it("does not offer a resend for an older failure, even if its report came last", async () => {
  open([
    { ...placed, type: "Confirmed" },
    { ...failed, canResend: false },
  ]);
  expect(await screen.findByText("لم تصل")).toBeVisible();
  expect(screen.queryByText(/لم تصل إلى العميلة/)).toBeNull();
  expect(screen.queryByText("إعادة الإرسال")).toBeNull();
  expect(screen.queryByText("اتصال")).toBeNull();
});

it("shows the latest failure without actions to read-only staff", async () => {
  open([failed], { canWrite: false });
  expect(await screen.findByText(/لم تصل إلى العميلة/)).toBeVisible();
  expect(screen.queryByText("إعادة الإرسال")).toBeNull();
  expect(screen.queryByText("اتصال")).toBeNull();
});

it.each([
  ["Refused", "لم يوصّلها واتساب إلى رقمها."],
  ["GivenUp", "تعذّر إرسالها طوال ٢٤ ساعة."],
])("explains %s without suggesting that the number has no WhatsApp", async (failure, words) => {
  open([{ ...failed, type: "Confirmed", failure }]);
  expect(await screen.findByText(words)).toBeVisible();
  expect(screen.getByRole("button", { name: "إعادة الإرسال" })).toBeVisible();
  expect(screen.queryByText("اتصال")).toBeNull();
});

it.each([
  ["NOTIFICATION_NOT_FOUND", /لا توجد رسالة/],
  ["NOTIFICATION_NOT_FAILED", /هذه الرسالة وصلت/],
  ["NOTIFICATION_OUTDATED", /تغيّرت حالة الطلب/],
] as const)("refreshes the order on %s", async (refusal, words) => {
  open([failed], { refusal });
  fireEvent.click(await screen.findByRole("button", { name: "إعادة الإرسال" }));
  expect(await screen.findByText(words)).toBeVisible();
  expect(await screen.findByText("أُرسلت")).toBeVisible();
});

it("asks again while waiting and stops after sending", async () => {
  const { read } = open([{ ...placed, state: "Waiting" }]);
  expect(await screen.findByText("في انتظار الإرسال")).toBeVisible();
  expect(await screen.findByText("أُرسلت", {}, { timeout: 6500 })).toBeVisible();
  expect(read).toHaveBeenCalledTimes(2);
}, 8000);
