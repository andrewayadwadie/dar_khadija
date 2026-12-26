import { expect, test } from "@playwright/test";
import { formatMoney } from "../packages/i18n/src/formatters";
import { addAdmin, adminsPage, finishedSignIn } from "./support/admins";
import { read } from "./support/catalog";
import { newPhone, registerCustomer } from "./support/customer";
import { dashboardUrl, signIn } from "./support/dashboard";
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
