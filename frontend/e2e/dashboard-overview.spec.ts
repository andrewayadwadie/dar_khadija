import { type Browser, expect, type Page, test } from "@playwright/test";
import type { components } from "../packages/api-client/src/schema";
import { cairoDay, formatMoney, formatNumber } from "../packages/i18n/src/formatters";
import {
  addAdmin,
  adminsPage,
  expectAccessible,
  expectAccessibleOnEveryScreen,
  finishedSignIn,
} from "./support/admins";
import { api, read } from "./support/catalog";
import { newPhone, registerCustomer } from "./support/customer";
import { dashboardUrl, signIn } from "./support/dashboard";
import { tabStops } from "./support/keyboard";
import { answerOneByOne, layoutShift } from "./support/layout-shift";
import { fillBag, openShop, orderBag, saveAddress } from "./support/orders";
import { expectWholeTablesOnPhone, overviewRequests, pretendBusyShop } from "./support/overview";

type Schemas = components["schemas"];

const PRICE = 640;

/** The Owner on the overview, on a device of her own. */
async function openOverview(browser: Browser) {
  const context = await browser.newContext({ baseURL: dashboardUrl });
  const page = await context.newPage();
  await signIn(page);
  return page;
}

const tile = (page: Page, label: string) =>
  page
    .getByRole("region", { name: "أرقام الفترة" })
    .locator("dl > div")
    .filter({ has: page.locator("dt", { hasText: label }) });
const card = (page: Page, title: string | RegExp) =>
  page
    .getByRole("main")
    .locator("section")
    .filter({ has: page.getByRole("heading", { level: 2, name: title }) });
const chip = (page: Page, name: string) => page.getByRole("button", { name, exact: true });

/** What the API counts, without the invisible marks that surround a number on the screen. */
async function figures(page: Page) {
  const [sales, orders, counts] = [
    await read<Schemas["OverviewSales"]>(page, "/overview/sales"),
    await read<Schemas["OverviewOrders"]>(page, "/overview/orders"),
    await read<Schemas["OrderCounts"]>(page, "/orders/counts"),
  ];
  return {
    delivered: sales.delivered.value,
    expected: sales.expected,
    placed: orders.placed.value,
    pending: counts.byStatus.Pending ?? 0,
  };
}

async function expectFigures(page: Page, wanted: Awaited<ReturnType<typeof figures>>) {
  await page.goto("/ar");
  await expect(tile(page, "مبيعات تم توصيلها")).toContainText(formatMoney(wanted.delivered, "ar"));
  await expect(tile(page, "مبيعات متوقعة")).toContainText(formatMoney(wanted.expected, "ar"));
  await expect(tile(page, "الطلبات الجديدة").locator("dd").first()).toHaveText(
    formatNumber(wanted.placed, "ar"),
  );
  await expect(
    card(page, "الطلبات حسب الحالة").getByRole("link", {
      name: `بانتظار التأكيد: ${formatNumber(wanted.pending, "ar")}، عرض الطلبات`,
    }),
  ).toBeVisible();
}

test("an order moves through the figures, from the shop to her door", async ({ browser }) => {
  test.setTimeout(120_000);
  const shop = await openShop(browser, { "معطف النظرة": PRICE });
  const customer = await browser.newContext();
  const page = await openOverview(browser);
  try {
    await registerCustomer(customer, newPhone(), "سلمى أحمد");
    await saveAddress(customer, "المنزل");
    const before = await figures(page);

    await fillBag(customer, [[shop.piece("معطف النظرة"), 1]]);
    const number = await orderBag(customer);
    // Nobody has confirmed it, so it is no revenue yet, not even expected.
    const placed = { ...before, placed: before.placed + 1, pending: before.pending + 1 };
    await expectFigures(page, placed);
    const pending = page.getByRole("complementary").locator('a[href="/ar/orders"]');
    await expect(
      pending.locator("[aria-hidden]").filter({ hasText: formatNumber(placed.pending, "ar") }),
    ).toBeVisible();
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByRole("button", { name: "القائمة" }).click();
    const drawer = page.getByRole("dialog", { name: "القائمة" });
    await expect(drawer.locator('a[href="/ar/orders"]')).toContainText(
      formatNumber(placed.pending, "ar"),
    );
    await page.keyboard.press("Escape");
    await expect(drawer).toBeHidden();
    await page.setViewportSize({ width: 1440, height: 900 });

    await page
      .getByRole("link", { name: /^بانتظار التأكيد: / })
      .first()
      .click();
    await expect(page).toHaveURL("/ar/orders?status=Pending");
    await page.getByRole("link", { name: number }).click();
    await page.getByRole("button", { name: "تأكيد الطلب" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "تأكيد الطلب" }).click();
    await expect(page.getByRole("dialog")).toBeHidden();
    // Confirmation refreshes the menu on the same order page.
    if (before.pending === 0) await expect(pending).toHaveText("الطلبات");
    else await expect(pending).toContainText(formatNumber(before.pending, "ar"));
    // Without the shipping, which is not what the shop sells.
    await expectFigures(page, {
      ...placed,
      expected: before.expected + PRICE,
      pending: before.pending,
    });

    await shop.deliver(number);
    await expectFigures(page, {
      ...placed,
      delivered: before.delivered + PRICE,
      pending: before.pending,
    });
    // Other tests sell more, but the piece is among the figures that the lists are made of.
    await expect(page.getByRole("table", { name: "أعلى المنتجات مبيعاً" })).toBeVisible();
    await expectAccessibleOnEveryScreen(page);
  } finally {
    await page.context().close();
    await customer.close();
    await shop.close();
  }
});

test("the period is in the address, survives a reload, and goes back", async ({ browser }) => {
  const page = await openOverview(browser);
  await expect(chip(page, "اليوم")).toHaveAttribute("aria-pressed", "true");

  const answer = page.waitForResponse((response) => response.url().includes("/overview/sales"));
  await chip(page, "آخر ٣٠ يوماً").click();
  await expect(page).toHaveURL("/ar?period=Last30");
  expect(new URL((await answer).url()).searchParams.get("period")).toBe("Last30");
  await page.reload();
  await expect(chip(page, "آخر ٣٠ يوماً")).toHaveAttribute("aria-pressed", "true");
  await expect(tile(page, "الطلبات الجديدة")).toContainText("عن الأيام الثلاثين السابقة");

  await chip(page, "أيام محددة").click();
  const days = page.getByRole("form", { name: "أيام محددة" });
  await days.getByLabel("من").fill("2026-01-31");
  await days.getByLabel("إلى").fill("2026-01-01");
  await days.getByRole("button", { name: "عرض الفترة" }).click();
  await expect(days.getByText("اليوم الأخير قبل اليوم الأول.")).toBeVisible();
  await expect(page).toHaveURL("/ar?period=Last30");
  const today = cairoDay(new Date());
  await days.getByLabel("من").fill(`${today.slice(0, 8)}01`);
  await days.getByLabel("إلى").fill(today);
  await days.getByRole("button", { name: "عرض الفترة" }).click();
  await expect(page).toHaveURL(`/ar?period=Custom&from=${today.slice(0, 8)}01&to=${today}`);
  await expect(tile(page, "الطلبات الجديدة")).toContainText("عن الفترة السابقة");
  await expectAccessible(page);

  await page.goBack();
  await expect(page).toHaveURL("/ar?period=Last30");
  await expect(chip(page, "آخر ٣٠ يوماً")).toHaveAttribute("aria-pressed", "true");
  await page.context().close();
});

test("order staff see the orders alone, and nothing else is asked for", async ({ browser }) => {
  test.setTimeout(60_000);
  const owner = await openOverview(browser);
  await owner.goto(adminsPage);
  const page = await finishedSignIn(browser, await addAdmin(owner, "موظف طلبات"));

  const asked = new Set<string>();
  page.on("request", (request) => {
    const { pathname } = new URL(request.url());
    if (pathname.startsWith("/api/v1/admin/")) asked.add(pathname.replace("/api/v1/admin/", ""));
  });
  await page.reload();
  await expect(tile(page, "الطلبات الجديدة").locator("dd").first()).toHaveText(/[٠-٩]/);
  await expect(page.getByRole("term")).toHaveCount(1);
  await expect(card(page, "الطلبات حسب الحالة").getByRole("listitem")).toHaveCount(7);
  await expect(card(page, /المبيعات|المنتجات|الكوبونات|بحث|تقييمات|رسائل/)).toHaveCount(0);
  await page.waitForLoadState("networkidle");
  // The last one is for the number beside "messages" in the menu.
  expect([...asked].sort()).toEqual([
    "auth/me",
    "auth/refresh",
    "messages/counts",
    "orders/counts",
    "orders/search",
    "overview/orders",
  ]);
  await expectAccessibleOnEveryScreen(page);

  // Nor does the API give it to her.
  expect((await api(page, "GET", "/overview/sales")).status()).toBe(403);
  await page.context().close();
  await owner.context().close();
});

test("restocking a sold-out variant removes it from the overview", async ({ browser }) => {
  test.setTimeout(90_000);
  const name = "رداء المخزون";
  const shop = await openShop(browser, { [name]: PRICE });
  const page = await openOverview(browser);
  try {
    const adjusted = await api(
      page,
      "POST",
      `/variants/${shop.piece(name).variantId}/stock-adjust`,
      { change: -20, reason: "Correction", note: null },
    );
    expect(adjusted.ok(), await adjusted.text()).toBe(true);
    await page.reload();
    const stock = card(page, /المخزون القليل/);
    await expect(stock.getByRole("listitem").filter({ hasText: name })).toContainText("نفد");
    await stock.getByRole("link", { name: "كل المخزون القليل" }).click();
    const row = page.getByRole("row").filter({ hasText: name });
    await row.getByRole("button", { name: /تعديل المخزون/ }).click();
    const dialog = page.getByRole("dialog", { name: "تعديل مخزون" });
    await dialog.getByLabel("الكمية").fill("20");
    await dialog.getByRole("combobox", { name: "السبب" }).selectOption("Restock");
    await dialog.getByRole("button", { name: "حفظ التعديل" }).click();
    await expect(dialog).toBeHidden();
    await expect(row).toHaveCount(0);
    await page.getByRole("complementary").getByRole("link", { name: "نظرة عامة" }).click();
    await expect(stock.getByRole("heading", { name: /المخزون القليل \([٠-٩]/ })).toBeVisible();
    await expect(stock).not.toContainText(name);
  } finally {
    await page.context().close();
    await shop.close();
  }
});

const looks = {
  ar: {
    periods: ["اليوم", "آخر ٧ أيام", "آخر ٣٠ يوماً", "هذا الشهر", "أيام محددة"],
    days: "أيام محددة",
    apply: "عرض الفترة",
    missing: "اختاري اليوم الأول واليوم الأخير.",
    comparedUntilNow: "اليوم لم ينتهِ بعد، لذلك تتوقف المقارنة عند نفس الوقت.",
    links: [
      "كل الطلبات",
      `بانتظار التأكيد: ${formatNumber(6, "ar")}، عرض الطلبات`,
      "كل المخزون القليل",
      "تقرير المنتجات",
      "تقرير الكوبونات",
      "تقرير البحث",
      "كل الطلبات المتأخرة",
      "مراجعة التقييمات",
      "كل الرسائل",
    ],
  },
  en: {
    periods: ["Today", "Last 7 days", "Last 30 days", "This month", "Chosen dates"],
    days: "Chosen dates",
    apply: "Show dates",
    missing: "Choose the first and the last day.",
    comparedUntilNow: "Today is not over, so the comparison stops at the same time of day.",
    links: [
      "All orders",
      "Pending: 6, show the orders",
      "All low stock",
      "Products report",
      "Coupons report",
      "Search report",
      "All late orders",
      "Review them",
      "All messages",
    ],
  },
};

// Arabic and light first, as everywhere; then English, then dark.
for (const [locale, colorScheme] of [
  ["ar", "light"],
  ["en", "light"],
  ["ar", "dark"],
  ["en", "dark"],
] as const)
  test(`the overview works from the keyboard and fits every width, ${locale} ${colorScheme}`, async ({
    browser,
  }) => {
    test.slow();
    const text = looks[locale];
    const [today = "", lastWeek = "", , , chosen = ""] = text.periods;
    const context = await browser.newContext({
      baseURL: dashboardUrl,
      viewport: { width: 1280, height: 900 },
      colorScheme,
      reducedMotion: "reduce",
    });
    const page = await context.newPage();
    await signIn(page);
    await pretendBusyShop(page);
    await page.goto(`/${locale}?period=Last30`);
    await expect(page.locator("html")).toHaveAttribute("data-theme", colorScheme);
    await expect(page.getByText(text.comparedUntilNow)).toBeVisible();
    await expect(page.getByRole("link", { name: text.links[0], exact: true })).toBeVisible();
    await page.waitForLoadState("networkidle");
    await expectAccessibleOnEveryScreen(page);
    await expectWholeTablesOnPhone(page);

    // Through the page to its end: every stop has a name and shows that it has the focus.
    await chip(page, today).focus();
    const stops = await tabStops(page, 60);
    expect(stops.slice(0, 4)).toEqual(text.periods.slice(1));
    expect(stops.filter((stop) => text.links.includes(stop))).toEqual(text.links);

    await chip(page, chosen).focus();
    await page.keyboard.press("Enter");
    const days = page.getByRole("form", { name: text.days });
    await expect(days).toBeVisible();
    await days.getByRole("button", { name: text.apply }).focus();
    await page.keyboard.press("Enter");
    await expect(days.getByText(text.missing)).toBeVisible();
    await expectAccessibleOnEveryScreen(page);

    // The next one is chosen without losing the place.
    await chip(page, lastWeek).focus();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(`/${locale}?period=Last7`);
    await expect(days).toBeHidden();
    await expect(chip(page, lastWeek)).toBeFocused();
    await context.close();
  });

test("nothing on the overview moves while its cards arrive", async ({ browser }) => {
  test.slow();
  const page = await openOverview(browser);
  await pretendBusyShop(page);
  const turn = await answerOneByOne(page, overviewRequests);
  for (const reducedMotion of ["reduce", "no-preference"] as const) {
    await page.emulateMedia({ reducedMotion });
    for (const order of ["downwards", "upwards"] as const) {
      turn.order = order;
      for (const size of [
        { width: 390, height: 844 },
        { width: 1440, height: 900 },
      ])
        for (const path of ["/ar", "/ar?period=Last30"]) {
          await page.setViewportSize(size);
          await page.goto(path);
          await page.waitForLoadState("networkidle");
          expect(
            await layoutShift(page),
            `${path} ${size.width}px ${order} ${reducedMotion}`,
          ).toBeLessThan(0.01);
        }
    }
  }
  await page.context().close();
});
