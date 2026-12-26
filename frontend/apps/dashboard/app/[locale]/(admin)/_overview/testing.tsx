import type { components } from "@dar-khadija/api-client";
import { ApiProvider } from "@dar-khadija/api-client";
import { LocaleProvider } from "@dar-khadija/ui";
import { render } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { vi } from "vitest";
import messages from "../../../../../../packages/i18n/src/messages/ar.json";
import { aMessage } from "../messages/testing";
import { aReview } from "../reviews/testing";
import { Overview } from "./Overview";

type Schemas = components["schemas"];

export const words = messages.dashboard;

/** What each role holds, as far as the overview is concerned. */
export const MANAGER = [
  "overview.read",
  "overview.full",
  "orders.read",
  "catalog.read",
  "reviews.read",
  "messages.read",
  "settings.read",
  "settings.write",
];
export const ORDER_STAFF = ["overview.read", "orders.read", "catalog.read", "messages.read"];

const range = { from: "2026-12-26", to: "2026-12-26" };
/** 10:42 in Cairo. */
const takenAt = "2026-12-26T08:42:00Z";

export const orders: Schemas["OverviewOrders"] = {
  range,
  takenAt,
  isComparedUntilNow: true,
  placed: { value: 24, previous: 18 },
};

const point = (from: string, delivered: number, expected: number) => ({
  from,
  to: from,
  delivered,
  expected,
});

export const sales: Schemas["OverviewSales"] = {
  range,
  takenAt,
  isComparedUntilNow: true,
  delivered: { value: 18_450, previous: 16_473 },
  expected: 9200,
  deliveredOrders: { value: 15, previous: 13 },
  averageOrder: { value: 1230, previous: 1267 },
  newCustomers: { value: 9, previous: 9 },
  chart: {
    unit: "Day",
    points: [
      ...Array.from({ length: 13 }, (_, day) => point(`2026-12-${13 + day}`, 1000 * day, 0)),
      point("2026-12-26", 18_450, 9200),
    ],
  },
};

export const top: Schemas["OverviewTop"] = {
  range,
  products: [
    {
      id: 1,
      nameAr: "عباية الندى",
      nameEn: "Nada abaya",
      cover: null,
      isDeleted: false,
      pieces: 12,
      revenue: 9600,
    },
    {
      id: 2,
      nameAr: "طرحة شيفون",
      nameEn: "Chiffon scarf",
      cover: null,
      isDeleted: true,
      pieces: 7,
      revenue: 1400,
    },
  ],
  coupons: [
    { id: 3, code: "EID25", isBatch: false, orders: 6, discountTotal: 900, revenue: 5100 },
    { id: 4, code: "VIP", isBatch: true, orders: 2, discountTotal: 150, revenue: 1350 },
  ],
};

const lateOrder = (id: number): Schemas["AdminOrderRow"] => ({
  id,
  number: `DK-26-${id}`,
  status: "Pending",
  isLate: true,
  placedAt: "2026-12-24T09:00:00Z",
  customerName: `سارة ${id}`,
  recipientName: null,
  recipientPhone: null,
  governorateNameAr: "القاهرة",
  governorateNameEn: "Cairo",
  total: 850,
  customer: { id, isBlocked: false },
});

const list = <Row,>(items: Row[], total = items.length) => ({
  items,
  page: 1,
  pageSize: items.length,
  total,
});

const messageRow = (id: number): Schemas["AdminMessageRow"] => {
  const { message, email, ...rest } = aMessage(id);
  return { ...rest, excerpt: message, email: email.state };
};

/** What the API says to each question the overview asks. */
export const answers = {
  "/stock/low": list(
    [0, 1, 1, 2].map((stockQuantity, i) => ({
      variantId: i + 1,
      productNameAr: "فستان",
      colorNameAr: "وردي",
      sizeCode: "M",
      stockQuantity,
    })),
    7,
  ) as unknown,
  "/overview/orders": orders as unknown,
  "/overview/sales": sales as unknown,
  "/overview/top": top as unknown,
  "/orders/counts": {
    byStatus: { Pending: 7, Confirmed: 5, Preparing: 3, Shipped: 4, Delivered: 1200, Returned: 2 },
    late: 5,
    newestId: 90,
  } as unknown,
  "/orders/search": list([31, 32, 33].map(lateOrder), 5) as unknown,
  "/reviews": list([aReview(1), aReview(2, { rating: 2 })], 4) as unknown,
  "/messages/search": list([messageRow(1), messageRow(2)], 6) as unknown,
  "/messages/counts": {
    new: 6,
    inProgress: 0,
    replied: 0,
    closed: 0,
    spam: 0,
    emailsFail: false,
  } as unknown,
  "/insights/search": {
    total: 60,
    top: [
      { query: "عباية سوداء", count: 31, averageResults: 12 },
      { query: "بيجامة", count: 2, averageResults: 0 },
    ],
    zeroResults: [],
  } as unknown,
  "/settings": {
    contact: { brandEmail: "hello@example.com", version: 1 },
    phones: [],
    socialLinks: [],
  } as unknown,
};

export type Path = keyof typeof answers;
export const nothing = list([]);
/** A refusal is not asked again, so the card fails at once. */
export const refused = () => Response.json({ code: "NOT_FOUND", status: 404 }, { status: 404 });

/** Draws the overview for a role. Give the answers that differ; a function is asked each time. */
export function showOverview(
  permissions: string[],
  changed: Partial<Record<Path, unknown>> = {},
  fullName = "ندى سامي",
) {
  const calls: { path: string; query: Record<string, string>; body: unknown }[] = [];
  const fetch = async (request: Request) => {
    const url = new URL(request.url);
    const path = url.pathname.replace("/api/v1/admin", "");
    if (path === "/auth/me") return Response.json({ id: 1, fullName, permissions });
    const text = await request.text();
    calls.push({
      path,
      query: Object.fromEntries(url.searchParams),
      body: text ? JSON.parse(text) : undefined,
    });
    const answer = { ...answers, ...changed }[path as Path];
    const given = await (typeof answer === "function" ? answer() : answer);
    return given instanceof Response ? given : Response.json(given);
  };
  // The title's words come in with it, and jsdom has none.
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      observe() {}
      disconnect() {}
    },
  );
  render(
    <NextIntlClientProvider locale="ar" messages={messages} timeZone="Africa/Cairo">
      <LocaleProvider locale="ar">
        <ApiProvider baseUrl="https://api.test" fetch={fetch}>
          <Overview />
        </ApiProvider>
      </LocaleProvider>
    </NextIntlClientProvider>,
  );
  return {
    calls,
    paths: () => [...new Set(calls.map(({ path }) => path))].sort(),
    askedFor: (path: Path) => calls.filter((call) => call.path === path),
  };
}
