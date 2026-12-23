import { randomUUID } from "node:crypto";
import { cairoDay, formatMoney } from "../packages/i18n/src/formatters";
import { type BrowserContext, expect, test } from "@playwright/test";
import type { components } from "../packages/api-client/src/schema";
import { api, read } from "./support/catalog";
import { newPhone, registerCustomer, storefront } from "./support/customer";
import { dashboardUrl, signIn } from "./support/dashboard";
import { fillBag, openShop, orderOf, type Piece, saveAddress } from "./support/orders";

async function placeOrder(customer: BrowserContext, pieces: [Piece, number][]) {
  await fillBag(customer, pieces);
  const addresses = await customer.request.get(`${storefront}/api/v1/me/addresses`);
  expect(addresses.ok()).toBe(true);
  const [address] = (await addresses.json()) as components["schemas"]["AddressView"][];
  if (!address) throw new Error("The customer needs a saved address");
  const quote = await customer.request.get(
    `${storefront}/api/v1/checkout?governorateId=${address.governorateId}`,
  );
  expect(quote.ok()).toBe(true);
  const shown = (await quote.json()) as components["schemas"]["CheckoutView"];
  const answer = await customer.request.post(`${storefront}/api/v1/checkout/place-order`, {
    data: {
      addressId: address.id,
      idempotencyKey: randomUUID(),
      seen: {
        lines: shown.lines.map(({ variantId, unitPrice, quantity }) => ({
          variantId,
          unitPrice,
          quantity,
        })),
        shippingFee: shown.shipping?.fee,
        total: shown.total,
      },
    },
  });
  expect(answer.status(), await answer.text()).toBe(201);
  return ((await answer.json()) as { orderNumber: string }).orderNumber;
}

test("loads new orders by choice, finds a phone, corrects delivery and accepts a partial return", async ({
  browser,
}) => {
  test.setTimeout(150_000);
  const shop = await openShop(browser, { "فستان سهرة": 300, "عباية سوداء": 500 });
  const customer = await browser.newContext();
  const otherCustomer = await browser.newContext();
  const admin = await browser.newContext({ baseURL: dashboardUrl });
  try {
    const phone = newPhone();
    await registerCustomer(customer, phone, "سلمى أحمد");
    await saveAddress(customer, "المنزل");
    const dress = shop.piece("فستان سهرة");
    const abaya = shop.piece("عباية سوداء");
    const oldNumber = await placeOrder(customer, [[dress, 1]]);
    await registerCustomer(otherCustomer, newPhone(), "نورا محمد");
    await saveAddress(otherCustomer, "المنزل");
    const otherNumber = await placeOrder(otherCustomer, [[abaya, 1]]);
    await admin.addInitScript(() => {
      window.print = () => {
        document.documentElement.dataset.printed = "true";
      };
    });
    const page = await admin.newPage();
    await signIn(page);
    const { shipping } = await read<components["schemas"]["AdminSettings"]>(page, "/settings");
    const updated = await api(page, "PUT", "/settings/shipping", {
      ...shipping,
      governorates: shipping.governorates.map((place) =>
        place.nameEn === "Giza" ? { ...place, shippingFee: 70 } : place,
      ),
    });
    expect(updated.ok(), await updated.text()).toBe(true);
    const counts = page.waitForResponse((response) => response.url().endsWith("/orders/counts"));
    await page.goto("/ar/orders");
    const firstCount = await counts;
    expect(firstCount.ok(), await firstCount.text()).toBe(true);
    await expect(page.getByRole("link", { name: oldNumber })).toBeVisible();
    await expect(page.getByRole("link", { name: otherNumber })).toBeVisible();
    const number = await placeOrder(customer, [
      [dress, 1],
      [abaya, 1],
    ]);

    await expect(page.getByText("طلبات جديدة")).toBeVisible({ timeout: 25_000 });
    await expect(page.getByRole("link", { name: number })).toHaveCount(0);
    await page.getByRole("button", { name: "عرض الطلبات الجديدة" }).click();
    await expect(page.getByRole("link", { name: number })).toBeVisible();

    const search = page.getByRole("main").getByRole("searchbox");
    await search.fill(`0${phone}`);
    await search.press("Enter");
    await expect(page.getByRole("link", { name: otherNumber })).toHaveCount(0);
    await expect(page.getByRole("link", { name: oldNumber })).toBeVisible();
    expect(page.url()).not.toContain(phone);
    await page.getByRole("link", { name: number }).click();

    await page.getByRole("button", { name: "تأكيد الطلب" }).click();
    let dialog = page.getByRole("dialog");
    await dialog.getByRole("textbox", { name: "ملاحظة" }).fill("تم التأكيد بالهاتف");
    await dialog.getByRole("button", { name: "تأكيد الطلب" }).click();
    await expect(page.getByText("تم التأكيد بالهاتف")).toBeVisible();
    await expect.poll(async () => (await orderOf(customer, number)).status).toBe("Confirmed");
    const tracking = await customer.newPage();
    await tracking.goto(`${storefront}/ar/account/orders/${number}`);
    await expect(tracking.locator('[aria-current="step"]')).toContainText("تم التأكيد");
    await expect(tracking.getByText("تم التأكيد بالهاتف")).toHaveCount(0);
    await tracking.close();

    await page.getByRole("button", { name: "تصحيح بيانات التوصيل" }).click();
    dialog = page.getByRole("dialog");
    await dialog.getByRole("combobox", { name: "المحافظة" }).selectOption({ label: "الجيزة" });
    await expect(dialog.getByText(formatMoney(870, "ar"))).toBeVisible();
    await dialog.getByRole("button", { name: "حفظ التصحيح" }).click();
    await expect(page.locator("bdi").filter({ hasText: /^الجيزة$/ })).toBeVisible();
    for (const action of ["تجهيز الطلب", "إخراج للتوصيل"]) {
      await page.getByRole("button", { name: action }).click();
      await page.getByRole("dialog").getByRole("button", { name: action }).click();
    }

    await page.getByRole("button", { name: "إجراءات الطلب" }).click();
    await page.getByRole("button", { name: "إرجاع قطع" }).click();
    dialog = page.getByRole("dialog");
    await dialog.getByRole("checkbox", { name: /فستان سهرة/ }).check();
    await dialog.getByRole("checkbox", { name: "إعادة للمخزون" }).check();
    await dialog.getByRole("button", { name: "تأكيد الإرجاع" }).click();

    await expect.poll(async () => (await orderOf(customer, number)).amountToCollect).toBe(570);
    expect((await orderOf(customer, number)).status).toBe("Delivered");
    expect(await shop.stock("فستان سهرة")).toBe(19);

    for (const [link, title, kind] of [
      ["طباعة الفاتورة", "فاتورة", "invoice"],
      ["طباعة بطاقة الشحن", "بطاقة الشحن", "slip"],
    ] as const) {
      const opening = page.waitForEvent("popup");
      await page.getByRole("link", { name: link }).click();
      const paper = await opening;
      await expect(paper.getByRole("heading", { name: title })).toBeVisible();
      await expect(paper.locator("main")).toHaveAttribute("data-theme", "light");
      await expect(paper.locator("main")).toHaveAttribute("data-paper", kind);
      await expect(paper.getByText(number)).toBeVisible();
      await expect(paper.locator("html")).toHaveAttribute("data-printed", "true");
      await paper.close();
    }

    const { placedAt } = await orderOf(customer, number);
    const day = cairoDay(placedAt);
    await page.goto("/ar/orders");
    await page.getByLabel("من", { exact: true }).fill(day);
    await expect(page).toHaveURL(/from=/);
    await page.getByLabel("إلى", { exact: true }).fill(day);
    await expect(page).toHaveURL(/to=/);
    const downloading = page.waitForEvent("download");
    await page.getByRole("button", { name: "تصدير CSV" }).click();
    const download = await downloading;
    expect(download.suggestedFilename()).toMatch(/\.csv$/);
    const bytes: Buffer[] = [];
    for await (const chunk of await download.createReadStream()) bytes.push(chunk);
    const csv = Buffer.concat(bytes);
    expect(Array.from(csv.subarray(0, 3))).toEqual([0xef, 0xbb, 0xbf]);
    expect(csv.toString("utf8")).toContain(number);
  } finally {
    await Promise.all([customer.close(), otherCustomer.close(), admin.close()]);
    await shop.close();
  }
});
