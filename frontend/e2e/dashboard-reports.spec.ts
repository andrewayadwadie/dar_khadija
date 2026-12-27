import { expect, type Page, test } from "@playwright/test";
import type { components } from "../packages/api-client/src/schema";
import { formatMoney } from "../packages/i18n/src/formatters";
import {
  addAdmin,
  adminsPage,
  expectAccessibleOnEveryScreen,
  finishedSignIn,
} from "./support/admins";
import { api, read } from "./support/catalog";
import { putCode } from "./support/coupons";
import { newPhone, registerCustomer } from "./support/customer";
import { dashboardUrl, signIn } from "./support/dashboard";
import { tabStops } from "./support/keyboard";
import { answerOneByOne, layoutShift } from "./support/layout-shift";
import { fillBag, openShop, orderBag, saveAddress } from "./support/orders";

test.use({ baseURL: dashboardUrl });

test("the same period and revenue across reports and the sales file", async ({ browser, page }) => {
  test.setTimeout(120_000);
  await signIn(page);
  const name = "فستان التقارير";
  const shop = await openShop(browser, { [name]: 625 });
  const customer = await browser.newContext();
  try {
    const revenue = async () =>
      (await read<{ delivered: { value: number } }>(page, "/overview/sales?period=Last30"))
        .delivered.value;
    const before = await revenue();
    await registerCustomer(customer, newPhone(), "نهى أحمد");
    await saveAddress(customer, "المنزل");
    await fillBag(customer, [[shop.piece(name), 2]]);
    await shop.deliver(await orderBag(customer));
    const total = await revenue();
    expect(total).toBeCloseTo(before + 1250, 2);
    await page.goto("/ar/reports");
    await expect(page).toHaveURL("/ar/reports/sales");
    await page.getByRole("button", { name: "آخر ٣٠ يوماً" }).click();
    await expect(page).toHaveURL("/ar/reports/sales?period=Last30");
    const nav = page.getByRole("navigation", { name: "التقارير" });
    const tabs = {
      sales: "المبيعات",
      categories: "الأقسام",
      products: "المنتجات",
      governorates: "المحافظات",
      coupons: "الكوبونات",
      cancellations: "الإلغاء والإرجاع",
    };
    for (const [path, label] of Object.entries(tabs)) {
      const tab = nav.getByRole("link", { name: label, exact: true });
      if (path !== "sales") await tab.click();
      await expect(page).toHaveURL("/ar/reports/" + path + "?period=Last30");
      await expect(tab).toHaveAttribute("aria-current", "page");
      await expect(page.getByRole("button", { name: "آخر ٣٠ يوماً" })).toHaveAttribute(
        "aria-pressed",
        "true",
      );
      if (path === "cancellations") {
        await expect(page.getByText("ما زالت مفتوحة", { exact: true })).toBeVisible();
        continue;
      }
      const table = page.getByRole("table", { name: label, exact: true });
      await expect(table.getByRole("row").last()).toContainText(formatMoney(total, "ar"));
      if (path === "sales") {
        const waiting = page.waitForEvent("download");
        await page.getByRole("button", { name: "تصدير CSV" }).click();
        const file = await waiting;
        const bytes: Buffer[] = [];
        for await (const chunk of await file.createReadStream()) bytes.push(chunk);
        const [header, ...sales] = Buffer.concat(bytes).toString("utf8").trim().split(/\r?\n/);
        expect(header).toContain("المبيعات (EGP)");
        expect(
          sales.reduce((sum, line) => sum + Number(line.replaceAll('"', "").split(",")[4]), 0),
        ).toBeCloseTo(total, 2);
      }
    }
  } finally {
    await customer.close();
    await shop.close();
  }
});

test("order staff have no report link and cannot open a report directly", async ({
  browser,
  page,
}) => {
  test.setTimeout(60_000);
  await signIn(page);
  await page.goto(adminsPage);
  const staff = await finishedSignIn(browser, await addAdmin(page, "موظف طلبات"));
  try {
    await staff.goto("/ar/reports/products");
    await expect(staff.getByText(/صفحة التقارير متاحة/)).toBeVisible();
    await expect(staff.getByRole("link", { name: "التقارير" })).toHaveCount(0);
  } finally {
    await staff.context().close();
  }
});

const reports = ["sales", "categories", "products", "governorates", "coupons", "cancellations"];
const looks = {
  ar: {
    nav: "التقارير",
    tabs: ["المبيعات", "الأقسام", "المنتجات", "المحافظات", "الكوبونات", "الإلغاء والإرجاع"],
    last30: "آخر ٣٠ يوماً",
    export: "تصدير CSV",
    groups: ["اليوم", "الأسبوع", "الشهر"],
    weekNote: "يبدأ الأسبوع يوم السبت.",
  },
  en: {
    nav: "Reports",
    tabs: [
      "Sales",
      "Categories",
      "Products",
      "Governorates",
      "Coupons",
      "Cancellations and returns",
    ],
    last30: "Last 30 days",
    export: "Export CSV",
    groups: ["Day", "Week", "Month"],
    weekNote: "A week starts on Saturday.",
  },
};

test.describe("reports with something in every row", () => {
  // Shares what beforeAll makes.
  test.describe.configure({ mode: "default" });
  const dress = "فستان الجداول";
  const scarf = "طرحة الجداول";
  let shop: Awaited<ReturnType<typeof openShop>>;

  /** Changes an order as its page does. */
  async function change(
    owner: Page,
    number: string,
    work: (order: components["schemas"]["AdminOrderView"]) => ["PATCH" | "POST", string, object],
  ) {
    const found = await api(owner, "POST", "/orders/search", { q: number });
    const { items } = (await found.json()) as components["schemas"]["PagedListOfAdminOrderRow"];
    const order = await read<components["schemas"]["AdminOrderView"]>(
      owner,
      `/orders/${items[0]?.id}`,
    );
    const [method, path, body] = work(order);
    const changed = await api(owner, method, `/orders/${order.id}/${path}`, {
      ...body,
      version: order.version,
    });
    expect(changed.ok(), await changed.text()).toBe(true);
  }

  // One order with a coupon, one of which a part came back, a cancelled one and an open one.
  test.beforeAll(async ({ browser }) => {
    test.setTimeout(120_000);
    shop = await openShop(browser, { [dress]: 1625, [scarf]: 240 });
    const customer = await browser.newContext();
    const order = async (...pieces: string[]) => {
      await fillBag(
        customer,
        pieces.map((name) => [shop.piece(name), 1]),
      );
      return orderBag(customer);
    };
    await registerCustomer(customer, newPhone(), "هناء فؤاد");
    await saveAddress(customer, "المنزل");
    const code = await shop.makeCoupon();
    await fillBag(customer, [[shop.piece(dress), 2]]);
    await putCode(customer, code);
    await shop.deliver(await orderBag(customer));

    const owner = await browser.newPage({ baseURL: dashboardUrl });
    await signIn(owner);
    const kept = await order(dress, scarf);
    await shop.deliver(kept);
    await change(owner, kept, ({ items }) => [
      "POST",
      "returns",
      { lines: [{ itemId: items[1]?.id, restock: true }] },
    ]);
    await change(owner, await order(scarf), () => [
      "PATCH",
      "status",
      { status: "Cancelled", cancelReason: "NoAnswer" },
    ]);
    await order(scarf);
    await owner.close();
    await customer.close();
  });

  test.afterAll(() => shop.close());

  // Arabic and light first, as everywhere; then English, then dark.
  for (const [locale, colorScheme] of [
    ["ar", "light"],
    ["en", "light"],
    ["ar", "dark"],
    ["en", "dark"],
  ] as const)
    test(`every report works from the keyboard and fits every width, ${locale} ${colorScheme}`, async ({
      browser,
    }) => {
      test.slow();
      const text = looks[locale];
      const context = await browser.newContext({
        baseURL: dashboardUrl,
        viewport: { width: 1280, height: 900 },
        colorScheme,
        reducedMotion: "reduce",
      });
      const page = await context.newPage();
      await signIn(page);
      const main = page.getByRole("main");
      await page.goto(`/${locale}/reports/sales?period=Last30`);
      await expect(page.locator("html")).toHaveAttribute("data-theme", colorScheme);
      const nav = main.getByRole("navigation", { name: text.nav });

      for (const [at, report] of reports.entries()) {
        const tab = nav.getByRole("link", { name: text.tabs[at], exact: true });
        if (at > 0) {
          await tab.focus();
          await page.keyboard.press("Enter");
        }
        await expect(page).toHaveURL(`/${locale}/reports/${report}?period=Last30`);
        await expect(tab).toHaveAttribute("aria-current", "page");
        // The way to the next report starts where she is.
        if (at > 0) await expect(tab).toBeFocused();
        const table = main.getByRole("table", { name: text.tabs[at], exact: true });
        await expect(table).toHaveAttribute("aria-busy", "false");
        expect(await table.getByRole("row").count()).toBeGreaterThan(2);
        await expectAccessibleOnEveryScreen(page);
      }

      await page.goto(`/${locale}/reports/sales?period=Last30`);
      await main.getByRole("button", { name: text.export }).focus();
      const stops = await tabStops(page, 30);
      expect(stops.slice(0, 6)).toEqual(text.tabs);
      expect(stops).toContain(text.last30);
      expect(stops.filter((stop) => text.groups.includes(stop)).slice(-3)).toEqual(text.groups);
      // The wide table scrolls with the keyboard, so it is a stop of its own.
      expect(stops.at(-1)).toBe(text.tabs[0]);
      const weekWord = text.groups[1] ?? "";
      const week = main.getByRole("button", { name: weekWord, exact: true });
      await week.focus();
      await page.keyboard.press("Enter");
      await expect(main.getByText(text.weekNote)).toBeVisible();
      await expect(main.getByRole("columnheader").first()).toHaveText(weekWord);
      await expect(week).toBeFocused();
      await expectAccessibleOnEveryScreen(page);
      await context.close();
    });

  test("nothing in a report moves while its answer arrives", async ({ browser }) => {
    test.slow();
    const context = await browser.newContext({ baseURL: dashboardUrl });
    const page = await context.newPage();
    await signIn(page);
    await answerOneByOne(page, ["admin/reports/"]);
    for (const reducedMotion of ["reduce", "no-preference"] as const) {
      await page.emulateMedia({ reducedMotion });
      for (const report of reports)
        for (const size of [
          { width: 390, height: 844 },
          { width: 1440, height: 900 },
        ]) {
          await page.setViewportSize(size);
          await page.goto(`/ar/reports/${report}?period=Last30`);
          await page.waitForLoadState("networkidle");
          expect(
            await layoutShift(page),
            `${report} ${size.width}px ${reducedMotion}`,
          ).toBeLessThan(0.01);
        }
    }
    await context.close();
  });
});
