import { cairoDay, formatMoney } from "../packages/i18n/src/formatters";
import { type BrowserContext, expect, type Locator, test } from "@playwright/test";
import type { components } from "../packages/api-client/src/schema";
import { expectAccessible, expectToFitEveryWidth } from "./support/admins";
import { api, read } from "./support/catalog";
import { putCode } from "./support/coupons";
import { newPhone, registerCustomer, storefront } from "./support/customer";
import { dashboardUrl, signIn } from "./support/dashboard";
import { checkTrap, tabStops } from "./support/keyboard";
import { fillBag, openShop, orderBag, orderOf, type Piece, saveAddress } from "./support/orders";

/** Orders these pieces to her default address, without the screens. Gives the order's number back. */
async function placeOrder(customer: BrowserContext, pieces: [Piece, number][]) {
  await fillBag(customer, pieces);
  return orderBag(customer);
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

test("returns one line of a discounted order at what she paid for it (012, US3)", async ({
  browser,
}) => {
  test.setTimeout(120_000);
  const shop = await openShop(browser, { "فستان سهرة": 600, "عباية سوداء": 900 });
  const customer = await browser.newContext();
  const admin = await browser.newContext({ baseURL: dashboardUrl });
  try {
    await registerCustomer(customer, newPhone(), "سلمى أحمد");
    await saveAddress(customer, "المنزل");
    const code = await shop.makeCoupon();
    await fillBag(customer, [
      [shop.piece("فستان سهرة"), 1],
      [shop.piece("عباية سوداء"), 1],
    ]);
    await putCode(customer, code);
    const number = await orderBag(customer);
    await admin.addInitScript(() => (window.print = () => {}));
    const page = await admin.newPage();
    await signIn(page);
    const found = await api(page, "POST", "/orders/search", { q: number });
    const { items } = (await found.json()) as components["schemas"]["PagedListOfAdminOrderRow"];
    const path = `/orders/${items[0]?.id}`;
    for (const status of ["Confirmed", "Preparing", "Shipped"]) {
      const { version } = await read<components["schemas"]["AdminOrderView"]>(page, path);
      const moved = await api(page, "PATCH", `${path}/status`, { status, version });
      expect(moved.ok(), await moved.text()).toBe(true);
    }

    const amounts = page.getByRole("region", { name: "إجماليات الطلب" }).getByRole("definition");
    await test.step("the order shows the discount, its code and each line's share", async () => {
      await page.goto(`/ar${path}`);
      await expect(amounts).toHaveText(
        [1500, -300, 50, 1250, 1250].map(
          (amount) => (amount < 0 ? "−" : "") + formatMoney(Math.abs(amount), "ar"),
        ),
      );
      await expect(page.getByText(`الخصم (${code})`)).toBeVisible();
      for (const [piece, share] of [
        ["فستان سهرة", 120],
        ["عباية سوداء", 180],
      ] as const)
        await expect(page.getByRole("listitem").filter({ hasText: piece })).toContainText(
          `الخصم −${formatMoney(share, "ar")}`,
        );
    });

    await test.step("the return takes 480 off, not 600", async () => {
      await page.getByRole("button", { name: "إجراءات الطلب" }).click();
      await page.getByRole("button", { name: "إرجاع قطع" }).click();
      const dialog = page.getByRole("dialog");
      await dialog.getByRole("checkbox", { name: /فستان سهرة/ }).check();
      await expect(dialog.getByText(formatMoney(770, "ar"))).toBeVisible();
      await dialog.getByRole("button", { name: "تأكيد الإرجاع" }).click();
      await expect(amounts.last()).toHaveText(formatMoney(770, "ar"));
      expect(await orderOf(customer, number)).toMatchObject({
        discount: 300,
        amountToCollect: 770,
      });
    });

    await test.step("the invoice has the discount, the slip only what to collect", async () => {
      await page.goto(`/ar/print${path}/invoice`);
      await expect(page.getByText(`الخصم (${code})`)).toBeVisible();
      await expect(page.getByRole("definition").last()).toHaveText(formatMoney(770, "ar"));
      await page.goto(`/ar/print${path}/slip`);
      await expect(page.getByRole("definition")).toHaveText([formatMoney(770, "ar")]);
    });
  } finally {
    await Promise.all([customer.close(), admin.close()]);
    await shop.close();
  }
});

const texts = {
  ar: {
    title: "الطلبات",
    confirm: "تأكيد الطلب",
    correct: "تصحيح بيانات التوصيل",
    note: "ملاحظة",
    actions: "إجراءات الطلب",
    cancel: "إلغاء الطلب",
    returning: "إرجاع قطع",
    dress: /فستان سهرة/,
  },
  en: {
    title: "Orders",
    confirm: "Confirm order",
    correct: "Correct delivery details",
    note: "Note",
    actions: "Order actions",
    cancel: "Cancel order",
    returning: "Return items",
    dress: /Order piece 0/,
  },
} as const;

test.describe("the orders pages for everyone", () => {
  test.use({ baseURL: dashboardUrl });

  let shop: Awaited<ReturnType<typeof openShop>>;
  /** One that waits to be confirmed, and one on its way that can come back. */
  const orders = { pending: { id: 0, number: "" }, shipped: { id: 0, number: "" } };

  test.beforeAll(async ({ browser }) => {
    test.setTimeout(150_000);
    shop = await openShop(browser, { "فستان سهرة": 300, "عباية سوداء": 500 });
    const customer = await browser.newContext();
    const page = await browser.newPage({ baseURL: dashboardUrl });
    try {
      await registerCustomer(customer, newPhone(), "سلمى أحمد");
      await saveAddress(customer, "المنزل");
      await signIn(page);
      for (const order of Object.values(orders)) {
        order.number = await placeOrder(customer, [
          [shop.piece("فستان سهرة"), 1],
          [shop.piece("عباية سوداء"), 2],
        ]);
        const found = await api(page, "POST", "/orders/search", { q: order.number });
        const { items } = (await found.json()) as components["schemas"]["PagedListOfAdminOrderRow"];
        order.id = items[0]?.id ?? 0;
      }
      for (const status of ["Confirmed", "Preparing", "Shipped"]) {
        const path = `/orders/${orders.shipped.id}`;
        const { version } = await read<components["schemas"]["AdminOrderView"]>(page, path);
        const moved = await api(page, "PATCH", `${path}/status`, { status, version });
        expect(moved.ok(), await moved.text()).toBe(true);
      }
    } finally {
      await Promise.all([customer.close(), page.close()]);
    }
  });

  test.afterAll(() => shop.close());

  // Arabic and light first, as everywhere; then English, then dark.
  for (const [locale, colorScheme] of [
    ["ar", "light"],
    ["en", "light"],
    ["ar", "dark"],
    ["en", "dark"],
  ] as const)
    test(`${locale} ${colorScheme}: they work from the keyboard and fit every width`, async ({
      page,
    }) => {
      test.setTimeout(150_000);
      await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
      await page.addInitScript(() => {
        window.print = () => {};
      });
      const text = texts[locale];
      const main = page.getByRole("main");
      const button = (name: string) => main.getByRole("button", { name, exact: true });
      /** On a desktop and a phone, and nothing sideways in between. */
      const checkPage = async () => {
        await expectAccessible(page);
        await expectToFitEveryWidth(page);
        await page.setViewportSize({ width: 390, height: 844 });
        await expectAccessible(page);
        await page.setViewportSize({ width: 1280, height: 900 });
      };
      /** Opens it from the control that has the focus, and gives the focus back to `opener`. */
      const checkDialog = async (
        name: string,
        opener: Locator,
        act?: (dialog: Locator) => Promise<void>,
      ) => {
        await page.keyboard.press("Enter");
        const dialog = page.getByRole("dialog", { name });
        await expect(dialog).toBeVisible();
        await act?.(dialog);
        await checkPage();
        await checkTrap(page, dialog, 6);
        await page.keyboard.press("Escape");
        await expect(dialog).toBeHidden();
        await expect(opener).toBeFocused();
      };
      const chooseAction = async (name: string) => {
        await button(text.actions).focus();
        await page.keyboard.press("Enter");
        await page.getByRole("button", { name, exact: true }).focus();
      };

      await page.setViewportSize({ width: 1280, height: 900 });
      await signIn(page);

      await test.step("the list", async () => {
        const link = main.getByRole("link", { name: orders.pending.number });
        await page.goto(`/${locale}/orders`);
        await expect(page.locator("html")).toHaveAttribute("data-theme", colorScheme);
        await expect(link).toBeVisible();
        await checkPage();
        await main.getByRole("searchbox").focus();
        expect(await tabStops(page, 40)).toContain(orders.pending.number);
        await main.getByRole("searchbox").focus();
        await page.keyboard.type(orders.pending.number);
        await page.keyboard.press("Enter");
        await expect(main.getByRole("link", { name: orders.shipped.number })).toHaveCount(0);
        await link.focus();
        await page.keyboard.press("Enter");
        await expect(page).toHaveURL(`/${locale}/orders/${orders.pending.id}`);
      });

      await test.step("an order that waits to be confirmed", async () => {
        await expect(button(text.confirm)).toBeVisible();
        await checkPage();
        await button(text.confirm).focus();
        const stops = await tabStops(page, 30);
        expect(stops).toEqual(expect.arrayContaining([text.actions, text.correct, text.note]));

        await button(text.confirm).focus();
        await checkDialog(text.confirm, button(text.confirm));
        await button(text.correct).focus();
        await checkDialog(text.correct, button(text.correct));
        await chooseAction(text.cancel);
        await checkDialog(text.cancel, button(text.actions));
      });

      await test.step("pieces that come back", async () => {
        await page.goto(`/${locale}/orders/${orders.shipped.id}`);
        await expect(button(text.actions)).toBeVisible();
        await chooseAction(text.returning);
        await checkDialog(text.returning, button(text.actions), async (dialog) => {
          await dialog.getByRole("checkbox", { name: text.dress }).focus();
          await page.keyboard.press("Space");
          await expect(dialog.getByRole("checkbox")).toHaveCount(3);
        });
      });

      // Paper is always Arabic and light.
      for (const kind of ["invoice", "slip"])
        await test.step(`the ${kind}`, async () => {
          await page.goto(`/ar/print/orders/${orders.shipped.id}/${kind}`);
          await expect(page.getByText(orders.shipped.number)).toBeVisible();
          await expect(page.getByRole("main")).toHaveAttribute("data-theme", "light");
          await expectAccessible(page);
        });
    });
});
