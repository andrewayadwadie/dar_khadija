import { readFile } from "node:fs/promises";
import { type Browser, expect, type Page, test } from "@playwright/test";
import {
  addAdmin,
  adminsPage,
  expectAccessible,
  expectAccessibleOnEveryScreen,
  finishedSignIn,
  toast,
} from "./support/admins";
import { api } from "./support/catalog";
import {
  newPhone,
  NEXT_CODE,
  registerCustomer,
  signInCustomer,
  storefront,
  CODE,
} from "./support/customer";
import { dashboardUrl, signIn } from "./support/dashboard";
import { fillBag, openShop, orderBag, saveAddress } from "./support/orders";

const LIST = "/ar/customers";
const name = "سلمى فؤاد";
const REASON = "طلبات وهمية متكررة";

/** The Owner, on a device of her own. */
async function openDashboard(browser: Browser) {
  const context = await browser.newContext({ baseURL: dashboardUrl });
  const page = await context.newPage();
  await signIn(page);
  return page;
}

const search = (page: Page) => page.getByRole("main").getByRole("searchbox");
const customers = (page: Page) => page.getByRole("table", { name: "العملاء" });
const button = (page: Page, text: string) => page.getByRole("button", { name: text, exact: true });
const card = (page: Page, title: string) =>
  page
    .getByRole("main")
    .locator("section")
    .filter({ has: page.getByRole("heading", { level: 2, name: title, exact: true }) });

/** Finds her by her phone and opens her page. */
async function openCustomer(page: Page, phone: string) {
  await page.goto(LIST);
  await search(page).fill(`0${phone}`);
  await search(page).press("Enter");
  await expect(customers(page).getByRole("link")).toHaveText([name]);
  await customers(page).getByRole("link", { name }).click();
  await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
}

test("a customer is found by phone, blocked while she shops, and let in again", async ({
  browser,
}) => {
  test.setTimeout(300_000); // Two codes for one phone wait for the real minute between them.
  const shop = await openShop(browser, { "فستان سهرة": 300 });
  const hers = await browser.newContext({ baseURL: storefront });
  const page = await openDashboard(browser);
  const phone = newPhone();
  let number = "";
  const shopping = await hers.newPage();
  try {
    await test.step("she has an order on its way, and her account is open", async () => {
      await registerCustomer(hers, phone, name);
      await saveAddress(hers, "المنزل");
      await fillBag(hers, [[shop.piece("فستان سهرة"), 1]]);
      number = await orderBag(hers);
      await shopping.goto(`/ar/account/orders/${number}`);
      await expect(shopping.getByText(number).first()).toBeVisible();
    });

    await test.step("the shop finds her and her last order in under 20 seconds, and no address has her phone", async () => {
      const addresses: string[] = [];
      page.on("request", (request) => addresses.push(request.url()));
      const start = Date.now();
      await openCustomer(page, phone);
      await expect(card(page, "الطلبات").getByRole("link", { name: number })).toBeVisible();
      expect(Date.now() - start).toBeLessThan(20_000);
      expect(addresses.length).toBeGreaterThan(0);
      expect([page.url(), ...addresses].filter((url) => url.includes(phone))).toEqual([]);
      await expect(card(page, "العناوين").getByText("شارع الطيران")).toBeVisible();
    });

    await test.step("a block says what it does, and wants a reason", async () => {
      await button(page, "حظر العميلة").click();
      const dialog = page.getByRole("dialog", { name: /^حظر/ });
      await expect(dialog.getByText("لديها طلب واحد مفتوح")).toBeVisible();
      await expectAccessible(page);
      const block = dialog.getByRole("button", { name: "حظر العميلة" });
      await block.click();
      await expect(dialog.getByText("اكتبي ٣ أحرف على الأقل.")).toBeVisible();
      await dialog.getByRole("textbox", { name: "سبب الحظر" }).fill(REASON);
      await block.click();
      await expect(toast(page, "تم حظر العميلة")).toBeVisible();
      await expect(dialog).toBeHidden();
      await expect(page.getByRole("alert").filter({ hasText: REASON })).toContainText(
        "هذه العميلة محظورة",
      );
      await expect(button(page, "إلغاء الحظر")).toBeFocused();
      await expectAccessibleOnEveryScreen(page);
    });

    await test.step("her order says so too, and goes on", async () => {
      await card(page, "الطلبات").getByRole("link", { name: number }).click();
      await expect(card(page, "العميلة").getByText("محظورة")).toBeVisible();
      await expect(button(page, "تأكيد الطلب")).toBeVisible();
      await card(page, "العميلة").getByRole("link", { name }).click();
      await expect(page).toHaveURL(/\/ar\/customers\/\d+$/);
    });

    await test.step("she is thrown out at her next step", async () => {
      const answer = await hers.request.get(`${storefront}/api/v1/me/orders/${number}?lang=ar`);
      expect(answer.status()).toBe(401);
      await shopping.goto("/ar/account/orders");
      await expect(shopping).toHaveURL(/\/ar\/login/);
    });

    await test.step("she cannot sign in, and is not told why", async () => {
      const phoneField = shopping.getByRole("textbox", { name: "رقم الموبايل" });
      const codeField = shopping.getByRole("textbox", { name: "رمز التحقق" });
      await expect(phoneField).toBeVisible();
      await phoneField.fill(`0${phone}`);
      await expect(async () => {
        if (await phoneField.isVisible())
          await shopping.getByRole("button", { name: "أرسلي الرمز" }).click();
        await expect(codeField).toBeVisible({ timeout: 2000 });
      }).toPass(NEXT_CODE);
      await codeField.fill(CODE);
      await expect(
        shopping.getByText("لا يمكن الدخول بهذا الحساب. تواصلي معنا لنساعدكِ."),
      ).toBeVisible();
      expect(await shopping.content()).not.toContain(REASON);
    });

    await test.step("after the block she signs in with a new code", async () => {
      await button(page, "إلغاء الحظر").click();
      const dialog = page.getByRole("dialog", { name: /^إلغاء حظر/ });
      await dialog.getByRole("button", { name: "إلغاء الحظر" }).click();
      await expect(toast(page, "تم إلغاء الحظر")).toBeVisible();
      await expect(page.getByText(REASON)).toHaveCount(0);
      await expect(button(page, "حظر العميلة")).toBeFocused();
      await signInCustomer(hers, phone);
      await shopping.goto(`/ar/account/orders/${number}`);
      await expect(shopping.getByText(number).first()).toBeVisible();
    });

    await test.step("the audit log has both, without her name and the reason", async () => {
      await page.goto("/ar/settings/audit-log?entityType=Customer");
      const log = page.getByRole("table");
      await expect(log.getByText("إلغاء حظر عميلة").first()).toBeVisible();
      await expect(log.getByText("حظر عميلة", { exact: true }).first()).toBeVisible();
      await expect(log).not.toContainText(name);
      await expect(log).not.toContainText(REASON);
    });
  } finally {
    await hers.close();
    await page.context().close();
    await shop.close();
  }
});

test("the Owner filters the list and downloads it, after a note", async ({ browser }) => {
  const unique = `نورهان ${Date.now().toString(36)}`;
  const phone = newPhone();
  const hers = await browser.newContext();
  await registerCustomer(hers, phone, unique);
  await hers.close();
  const page = await openDashboard(browser);
  await page.goto(LIST);

  await page.getByLabel("الطلبات", { exact: true }).selectOption("بدون طلبات");
  await expect(page).toHaveURL(`${LIST}?hasOrders=false`);
  await page.getByLabel("العمر من").fill("٢٠");
  await page.getByLabel("العمر إلى").fill("٣٠");
  await page.getByLabel("العمر إلى").press("Enter");
  await expect(page).toHaveURL(`${LIST}?ageFrom=20&ageTo=30&hasOrders=false`);
  await search(page).fill(unique);
  await expect(customers(page).getByRole("link")).toHaveText([unique]);
  expect(decodeURIComponent(page.url())).not.toContain(unique);
  await expectAccessibleOnEveryScreen(page);

  await button(page, "تصدير CSV").click();
  const note = page.getByRole("dialog", { name: "قبل تنزيل بيانات العميلات" });
  await expect(note.getByText("العميلات لم يوافقن على رسائل تسويقية")).toBeVisible();
  await expect(note.getByText("في الملف عميلة واحدة")).toBeVisible();
  await expectAccessible(page);
  const download = page.waitForEvent("download");
  await note.getByRole("button", { name: "تنزيل الملف" }).click();
  const file = await download;
  expect(file.suggestedFilename()).toBe("dar-khadija-customers.csv");
  const rows = (await readFile(await file.path(), "utf8")).trim().split("\r\n");
  expect(rows).toHaveLength(2);
  expect(rows[0]).toContain("إجمالي المشتريات (EGP)");
  expect(rows[1]).toContain(unique);
  expect(rows[1]).toContain(`0${phone.slice(0, 3)} ${phone.slice(3, 6)} ${phone.slice(6)}`);
  await expect(note).toBeHidden();
  await expect(button(page, "تصدير CSV")).toBeFocused();

  // The filters are gone with one press, and "back" brings them again.
  await button(page, "مسح الفلاتر").click();
  await expect(page).toHaveURL(LIST);
  await page.goBack();
  await expect(page.getByLabel("العمر من")).toHaveValue("٢٠");

  await page.goto("/ar/settings/audit-log?entityType=Customer");
  await expect(page.getByText("تم تصدير العملاء").first()).toBeVisible();
  await page.context().close();
});

test("order staff find one customer at a time, and are sent nothing more", async ({ browser }) => {
  test.setTimeout(90_000);
  const phone = newPhone();
  const hers = await browser.newContext();
  await registerCustomer(hers, phone, name);
  await hers.close();
  const owner = await openDashboard(browser);
  await owner.goto(adminsPage);
  const page = await finishedSignIn(browser, await addAdmin(owner, "موظف طلبات"));

  await page.goto(LIST);
  await expect(page.getByText("اكتبي الاسم أو رقم الموبايل كاملاً.")).toBeVisible();
  await expect(page.getByRole("table")).toHaveCount(0);
  await expectAccessible(page);

  const asked = new Set<string>();
  page.on("request", (request) => {
    const path = new URL(request.url()).pathname.split("/api/v1/admin/")[1];
    if (path?.startsWith("customers")) asked.add(path.replace(/\d+/, "{id}"));
  });
  await search(page).fill(`0${phone}`);
  await customers(page).getByRole("link", { name }).click();
  await expect(card(page, "العناوين").getByText("لا توجد عناوين محفوظة")).toBeVisible();
  await expect(card(page, "الطلبات").getByText("لم تطلب بعد")).toBeVisible();
  await expect(card(page, "الرسائل").getByText("لا توجد رسائل منها")).toBeVisible();
  await expect(page.getByRole("main").getByRole("heading", { level: 2 })).toHaveCount(3);
  await expect(button(page, "حظر العميلة")).toHaveCount(0);
  await page.waitForLoadState("networkidle");
  expect([...asked].sort()).toEqual(["customers/search", "customers/{id}"]);
  await expectAccessibleOnEveryScreen(page);

  // Nor does the API give it to her.
  const id = /\d+$/.exec(page.url())?.[0];
  for (const path of [`/customers/${id}/details`, `/customers/${id}/coupons`])
    expect((await api(page, "GET", path)).status(), path).toBe(403);
  for (const path of ["/customers/list", "/customers/export", `/customers/${id}/block`])
    expect((await api(page, "POST", path, {})).status(), path).toBe(403);
  await page.context().close();
  await owner.context().close();
});
