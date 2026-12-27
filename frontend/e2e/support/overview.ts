import { expect, type Page } from "@playwright/test";
import type { components } from "../../packages/api-client/src/schema";
import { cairoDay } from "../../packages/i18n/src/formatters";

type Schemas = components["schemas"];

const HOUR = 3_600_000;
const ago = (hours: number) => new Date(Date.now() - hours * HOUR).toISOString();

/** What the overview asks for, from the top of the page to its end. */
export const overviewRequests = [
  "overview/orders",
  "overview/sales",
  "orders/counts",
  "stock/low",
  "overview/top",
  "insights/search",
  "orders/search",
  "admin/reviews?",
  "messages/search",
];

/** On a phone no column of a table on this page is beyond the edge, where only a swipe would show it. */
export async function expectWholeTablesOnPhone(page: Page) {
  const tables = page
    .getByRole("main")
    .getByRole("group")
    .filter({ has: page.getByRole("table") });
  for (const width of [390, 375]) {
    await page.setViewportSize({ width, height: 844 });
    await expect(tables).not.toHaveCount(0);
    await expect
      .poll(
        () =>
          tables.evaluateAll((all) =>
            all
              .filter((table) => table.scrollWidth > table.clientWidth)
              .map((table) => table.getAttribute("aria-label")),
          ),
        { message: `at ${width}px` },
      )
      .toEqual([]);
  }
  await page.setViewportSize({ width: 1280, height: 900 });
}

/**
 * Every card of the last 30 days is full, and both warnings are there. A shop that a test made has none of the orders
 * that have waited for more than a day.
 */
export async function pretendBusyShop(page: Page) {
  const dayAt = (at: number) => cairoDay(new Date(ago(24 * (29 - at))));
  const days = Array.from({ length: 30 }, (_, at) => dayAt(at));
  const taken = {
    range: { from: dayAt(0), to: dayAt(29) },
    takenAt: new Date().toISOString(),
    isComparedUntilNow: true,
  };
  const orders: Schemas["OverviewOrders"] = { ...taken, placed: { value: 58, previous: 51 } };
  const sales: Schemas["OverviewSales"] = {
    ...taken,
    delivered: { value: 48250.5, previous: 41200 },
    expected: 9300,
    deliveredOrders: { value: 37, previous: 31 },
    averageOrder: { value: 1304.07, previous: 1329.03 },
    newCustomers: { value: 24, previous: 24 },
    chart: {
      unit: "Day",
      points: days.map((day, at) => ({
        from: day,
        to: day,
        delivered: (at * 733) % 4200,
        expected: at > 25 ? 1200 : 0,
      })),
    },
  };
  const names: [string, string][] = [
    ["فستان سهرة ساتان", "Satin evening dress"],
    ["عباية كريب سوداء", "Black crepe abaya"],
    ["بلوزة قطن مزخرفة", "Printed cotton blouse"],
    ["طرحة حرير", "Silk scarf"],
    ["فستان كتان واسع بأكمام طويلة وحزام", "Loose linen dress with long sleeves and a belt"],
  ];
  const top: Schemas["OverviewTop"] = {
    range: taken.range,
    products: names.map(([nameAr, nameEn], at) => ({
      id: at + 1,
      nameAr,
      nameEn,
      cover: null,
      isDeleted: at === 3,
      pieces: 21 - at * 3,
      revenue: 18200 - at * 2875.5,
    })),
    coupons: ["EID20", "VIP-7KQ2", "WELCOME50"].map((code, at) => ({
      id: at + 1,
      code,
      isBatch: at === 1,
      orders: 9 - at,
      discountTotal: 2140.75 - at * 300,
      revenue: 9800 - at * 1200,
    })),
  };
  const counts: Schemas["OrderCounts"] = {
    byStatus: {
      Pending: 6,
      Confirmed: 4,
      Preparing: 2,
      Shipped: 5,
      Delivered: 1240,
      Cancelled: 87,
      Returned: 31,
    },
    late: 4,
    newestId: 900,
  };
  const page1 = { page: 1, pageSize: 4 };
  const lowStock: Schemas["PagedListOfLowStockItem"] = {
    ...page1,
    total: 14,
    items: names.slice(0, 4).map(([productNameAr, productNameEn], at) => ({
      variantId: at + 1,
      productId: at + 1,
      productNameAr,
      productNameEn,
      productStatus: "Active",
      sku: `DK-${at}`,
      colorId: 1,
      colorNameAr: "أسود",
      colorNameEn: "Black",
      sizeId: 1,
      sizeCode: "M",
      stockQuantity: at,
    })),
  };
  const late: Schemas["PagedListOfAdminOrderRow"] = {
    ...page1,
    total: 4,
    items: ["منى عادل", "سارة محمود", "هدى سمير"].map((name, at) => ({
      id: 800 + at,
      number: `DK-261201-10${at}2`,
      status: "Pending",
      isLate: true,
      placedAt: ago(30 + at * 7),
      customerName: name,
      recipientName: name,
      recipientPhone: "+201012345678",
      governorateNameAr: "القاهرة",
      governorateNameEn: "Cairo",
      total: 1250 + at * 640,
      customer: null,
    })),
  };
  const comment = "القماش ناعم والخياطة متقنة، لكن اللون أفتح قليلاً من الصورة. ".repeat(3);
  const reviews: Schemas["PagedListOfAdminReviewView"] = {
    ...page1,
    total: 5,
    items: names.slice(0, 2).map(([nameAr, nameEn], at) => ({
      id: at + 1,
      version: "AAAAAAAAB9E=",
      product: { id: at + 1, nameAr, nameEn, cover: null, isVisible: true, isDeleted: false },
      rating: 5 - at,
      comment,
      nameAr: "ريم خ.",
      nameEn: "ريم خ.",
      isGuest: false,
      isVerified: true,
      status: "Pending",
      isFeatured: false,
      internalNote: null,
      sentAt: ago(5 + at),
      moderatedBy: null,
      moderatedAt: null,
    })),
  };
  const messages: Schemas["PagedListOfAdminMessageRow"] = {
    ...page1,
    total: 3,
    items: ["دينا فتحي", "سلمى حسن"].map((name, at) => ({
      id: at + 1,
      name,
      phone: "+201112340002",
      type: at === 0 ? "Inquiry" : "OrderIssue",
      orderNumber: null,
      excerpt: "هل العباية السوداء ستعود بمقاس أكبر قريباً؟ أريدها قبل نهاية الشهر إن أمكن.",
      status: "New",
      isRead: false,
      isChecked: true,
      email: "Sent",
      handledBy: null,
      sentAt: ago(2 + at),
    })),
  };
  const searches: Schemas["SearchInsights"] = {
    total: 143,
    top: ["فستان سهرة", "عباية سوداء", "جاكيت جلد", "طرحة حرير", "بلوزة شيفون"].map(
      (query, at) => ({ query, count: 48 - at * 9, averageResults: at === 2 ? 0 : 6 }),
    ),
    zeroResults: [],
  };

  for (const [path, json] of [
    ["overview/orders**", orders],
    ["overview/sales**", sales],
    ["overview/top**", top],
    ["orders/counts", counts],
    ["stock/low**", lowStock],
    ["orders/search", late],
    ["reviews?**", reviews],
    ["messages/search", messages],
    ["insights/search**", searches],
  ] as const)
    await page.route(`**/api/v1/admin/${path}`, (route) => route.fulfill({ json }));

  // Both warnings above the figures: no brand email, and emails that do not get through.
  for (const [path, change] of [
    [
      "settings",
      (settings: Schemas["AdminSettings"]) => ({
        ...settings,
        contact: { ...settings.contact, brandEmail: null },
      }),
    ],
    ["messages/counts", (all: Schemas["MessageCounts"]) => ({ ...all, emailsFail: true })],
  ] as const)
    await page.route(`**/api/v1/admin/${path}`, async (route) => {
      const response = await route.fetch();
      await route.fulfill({ response, json: change((await response.json()) as never) });
    });
}
