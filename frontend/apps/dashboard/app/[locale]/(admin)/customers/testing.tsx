import { ApiProvider, type components } from "@dar-khadija/api-client";
import { LocaleProvider } from "@dar-khadija/ui";
import { render } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import type { ReactNode } from "react";
import { vi } from "vitest";
import ar from "../../../../../../packages/i18n/src/messages/ar.json";
import { standInForLayout } from "@/components/editor/testing";
import { ToastProvider } from "@/components/ToastProvider";
import { aMessage } from "../messages/testing";
import { aReview } from "../reviews/testing";
import type { Customer, CustomerDetails, CustomerRow } from "./customers";

type Schemas = components["schemas"];

export const words = ar.dashboard;
export const PHONE = "+201001234567";
export const ME = "منى حسن";

const order = ["orders.read", "messages.read", "customers.read"];
export const ORDER_STAFF = [...order, "overview.read", "catalog.read"];
export const MANAGER = [
  ...ORDER_STAFF,
  "overview.full",
  "reviews.read",
  "coupons.read",
  "customers.full",
  "customers.write",
];
export const OWNER = [...MANAGER, "customers.export"];

export const aRow = (id: number, more: Partial<CustomerRow> = {}): CustomerRow => ({
  id,
  name: `سارة ${id}`,
  phone: `+20100000000${id}`,
  orders: 3,
  totalSpent: 1850,
  lastOrderAt: "2026-12-20T10:00:00Z",
  registeredAt: "2026-11-02T10:00:00Z",
  isBlocked: false,
  ...more,
});

export const anAddress = (id: number, more: Partial<Schemas["AdminCustomerAddress"]> = {}) => ({
  id,
  label: "البيت",
  governorateNameAr: "القاهرة",
  governorateNameEn: "Cairo",
  city: "مدينة نصر",
  area: null,
  street: `شارع ${id}`,
  building: "7",
  floor: "2",
  apartment: null,
  landmark: null,
  extraPhone: null,
  isDefault: false,
  ...more,
});

export const aCustomer = (more: Partial<Customer> = {}): Customer => ({
  id: 5,
  name: "سلمى فؤاد",
  phone: PHONE,
  isBlocked: false,
  openOrders: 0,
  addresses: [anAddress(1, { isDefault: true })],
  ...more,
});

export const someDetails = (more: Partial<CustomerDetails> = {}): CustomerDetails => ({
  email: "salma@example.com",
  gender: "Female",
  dateOfBirth: "1998-03-09",
  locale: "Ar",
  registeredAt: "2026-11-02T10:00:00Z",
  lastSignInAt: "2026-12-25T18:00:00Z",
  orders: 12,
  delivered: 8,
  cancelled: 2,
  returned: 1,
  totalSpent: 9400,
  block: null,
  ...more,
});

export const anOrder = (
  id: number,
  more: Partial<Schemas["AdminOrderRow"]> = {},
): Schemas["AdminOrderRow"] => ({
  id,
  number: `DK-261220-${String(id).padStart(4, "0")}`,
  status: "Delivered",
  isLate: false,
  placedAt: "2026-12-20T10:00:00Z",
  customerName: "سلمى فؤاد",
  recipientName: null,
  recipientPhone: null,
  governorateNameAr: "القاهرة",
  governorateNameEn: "Cairo",
  total: 850,
  customer: { id: 5, isBlocked: false },
  ...more,
});

export const aUse = (orderId: number): Schemas["CustomerCouponUse"] => ({
  couponId: 3,
  code: "EID25",
  orderId,
  orderNumber: `DK-261220-${String(orderId).padStart(4, "0")}`,
  placedAt: "2026-12-20T10:00:00Z",
  status: "Delivered",
  discount: 120,
});

const messageRow = (id: number): Schemas["AdminMessageRow"] => {
  const { message, email, ...rest } = aMessage(id);
  return { ...rest, excerpt: message, email: email.state };
};

export const problem = (status: number, code: string, more: object = {}) =>
  Response.json({ title: code, status, code, traceId: "t", ...more }, { status });

/** One page of a list, as the API cuts it. */
const pageOf = <Row,>(rows: Row[], page = 1, pageSize = 24) => ({
  items: rows.slice((page - 1) * pageSize, page * pageSize),
  page,
  pageSize,
  total: rows.length,
});

interface Shop {
  permissions?: string[];
  rows?: CustomerRow[];
  found?: Schemas["FoundCustomer"][];
  customer?: Customer;
  details?: CustomerDetails;
  orders?: Schemas["AdminOrderRow"][];
  messages?: Schemas["AdminMessageRow"][];
  reviews?: Schemas["AdminReviewView"][];
  coupons?: Schemas["CustomerCouponUse"][];
}

/** An API that knows one customer and a list, and can block her. */
export function fakeApi({
  permissions = MANAGER,
  rows = [aRow(1), aRow(2, { isBlocked: true })],
  found = [],
  customer = aCustomer(),
  details = someDetails(),
  orders = [anOrder(9)],
  messages = [messageRow(1)],
  reviews = [aReview(1)],
  coupons = [aUse(9)],
}: Shop = {}) {
  const sent: { method: string; path: string; search: string; body: unknown }[] = [];
  const refusals = new Map<string, () => Response | Promise<Response>>();
  const now = { customer, details };

  async function answer(request: Request): Promise<Response> {
    const url = new URL(request.url);
    const text = await request.text();
    const body = (text ? JSON.parse(text) : {}) as {
      page?: number;
      pageSize?: number;
      reason?: string;
    };
    const path = url.pathname.replace("/api/v1/admin", "");
    if (path === "/auth/me") return Response.json({ id: 1, fullName: ME, permissions });
    sent.push({
      method: request.method,
      path,
      search: url.search,
      body: text ? body : undefined,
    });
    const refusal = refusals.get(path);
    if (refusal) return refusal();

    const query = (name: string) => Number(url.searchParams.get(name) ?? 0) || undefined;
    switch (path) {
      case "/customers/list":
        return Response.json(pageOf(rows, body.page, body.pageSize));
      case "/customers/search":
        return Response.json(found);
      case "/customers/export":
        return new Response("الاسم\r\n", { headers: { "Content-Type": "text/csv" } });
      case "/customers/5":
        return Response.json(now.customer);
      case "/customers/5/details":
        return Response.json(now.details);
      case "/customers/5/coupons":
        return Response.json(pageOf(coupons, query("page"), query("pageSize")));
      case "/orders/search":
        return Response.json(pageOf(orders, body.page, body.pageSize));
      case "/messages/search":
        return Response.json(pageOf(messages, body.page, body.pageSize));
      case "/reviews":
        return Response.json(pageOf(reviews, query("page"), query("pageSize")));
      case "/customers/5/block":
        block(body.reason ?? "", ME);
        return Response.json(now.details);
      case "/customers/5/unblock":
        unblock();
        return Response.json(now.details);
    }
    return problem(404, "NOT_FOUND");
  }

  function block(reason: string, by: string) {
    now.customer = { ...now.customer, isBlocked: true };
    now.details = { ...now.details, block: { reason, by, at: "2026-12-26T09:00:00Z" } };
  }
  function unblock() {
    now.customer = { ...now.customer, isBlocked: false };
    now.details = { ...now.details, block: null };
  }

  return {
    answer,
    sent,
    /** What a colleague does while she looks. */
    block,
    unblock,
    change: (more: Partial<Customer>) => {
      now.customer = { ...now.customer, ...more };
    },
    /** From now on this path is answered like this. Without an answer it works again. */
    refuse: (path: string, answer?: () => Response | Promise<Response>) => {
      if (answer) refusals.set(path, answer);
      else refusals.delete(path);
    },
    paths: () => [...new Set(sent.map(({ path }) => path))].sort(),
    bodies: (path: string) => sent.filter((call) => call.path === path).map(({ body }) => body),
  };
}

/** Draws a screen of this section with everything around it that it asks for. */
export function show(children: ReactNode, api: ReturnType<typeof fakeApi>) {
  standInForLayout();
  // jsdom has no popovers, which the toasts use.
  HTMLElement.prototype.showPopover = vi.fn();
  HTMLElement.prototype.hidePopover = vi.fn();
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  return render(
    <NextIntlClientProvider locale="ar" messages={ar} timeZone="Africa/Cairo">
      <LocaleProvider locale="ar">
        <ToastProvider>
          <ApiProvider baseUrl="https://api.test" fetch={api.answer}>
            {children}
          </ApiProvider>
        </ToastProvider>
      </LocaleProvider>
    </NextIntlClientProvider>,
  );
}
