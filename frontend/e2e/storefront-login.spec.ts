import { devices, expect, type Page, test } from "@playwright/test";
import type { components } from "../packages/api-client/src/schema";
import { api, makeCategory, makeProduct, read } from "./support/catalog";
import { CODE, cookieNames, lists, newPhone, NEXT_CODE, storefront } from "./support/customer";
import { dashboardUrl, signIn } from "./support/dashboard";

const name = "فستان التسجيل";
const phone = newPhone();
let shelf: { categoryId: number; id: number; variantId: number; path: string };

test.beforeAll(async ({ browser }) => {
  const page = await browser.newPage({ baseURL: dashboardUrl });
  await signIn(page);
  const run = Date.now().toString(36);
  const categoryId = await makeCategory(page, "رف التسجيل", `Sign-in shelf ${run}`, false);
  const id = await makeProduct(
    page,
    categoryId,
    { ar: name, en: `Sign-in dress ${run}` },
    { stock: 20, picture: true, publish: true },
  );
  const product = await read<components["schemas"]["ProductView"]>(page, `/products/${id}`);
  const [variant] = product.variants;
  if (!variant) throw new Error("The product has no variant");
  shelf = { categoryId, id, variantId: variant.id, path: `/ar/p/${product.slug}` };
  await page.close();
});

test.afterAll(async ({ browser }) => {
  const page = await browser.newPage({ baseURL: dashboardUrl });
  await signIn(page);
  expect((await api(page, "DELETE", `/products/${shelf.id}`)).ok()).toBe(true);
  expect((await api(page, "DELETE", `/categories/${shelf.categoryId}`)).ok()).toBe(true);
  await page.close();
});

const title = (page: Page, text: string) => page.getByRole("heading", { level: 1, name: text });
const phoneField = (page: Page) => page.getByRole("textbox", { name: "رقم الموبايل" });
const codeField = (page: Page) => page.getByRole("textbox", { name: "رمز التحقق" });
const press = (page: Page, button: string) => page.getByRole("button", { name: button }).click();
const bagIcon = (page: Page) => page.getByRole("banner").getByRole("link", { name: /^الحقيبة/ });

test("a new shopper registers from a product page, and her bag follows her to a second browser", async ({
  browser,
}) => {
  test.setTimeout(150_000); // The second code for one phone waits for the real minute between two codes.
  const phoneContext = await browser.newContext({
    ...devices["Pixel 7"],
    colorScheme: "light",
    baseURL: storefront,
  });
  const page = await phoneContext.newPage();

  await test.step("she is a guest with a bag and a favourite", async () => {
    await page.goto(shelf.path);
    await expect(title(page, name)).toBeVisible();
    await press(page, "أضيفي إلى الحقيبة");
    await expect(bagIcon(page)).toHaveAccessibleName("الحقيبة ١");
    expect(
      (await phoneContext.request.put(`${storefront}/api/v1/favorites/${shelf.id}`)).ok(),
    ).toBe(true);
    expect(await cookieNames(phoneContext)).toContain("guest_id");
  });

  await test.step("the menu leads to the sign-in, which sends a code", async () => {
    await page.getByRole("button", { name: "القائمة" }).click();
    await page.getByRole("link", { name: "تسجيل الدخول" }).click();
    await expect(title(page, "تسجيل الدخول")).toBeVisible();
    await phoneField(page).fill(`0${phone}`);
    await expect(phoneField(page)).toHaveValue(phone);
    await press(page, "أرسلي الرمز");
    await expect(title(page, "اكتبي رمز التحقق")).toBeFocused();
  });

  await test.step("the code step is still there after a reload, and counts wrong codes", async () => {
    await page.reload();
    await expect(page.getByText(`+20 ${phone}`)).toBeVisible();
    await codeField(page).fill("000001");
    await expect(page.getByRole("alert").filter({ hasText: "بقيت ٤ محاولات" })).toBeVisible();
    await expect(codeField(page)).toHaveValue("");
    await codeField(page).fill(CODE);
  });

  await test.step("she completes her profile and is back at the product", async () => {
    await expect(title(page, "أكملي بياناتكِ")).toBeFocused();
    await page.getByRole("textbox", { name: "الاسم الكامل" }).fill("مريم أحمد");
    await page.getByRole("combobox", { name: "اليوم" }).selectOption("14");
    await page.getByRole("combobox", { name: "الشهر" }).selectOption("فبراير");
    await page.getByRole("combobox", { name: "السنة" }).selectOption("2000");
    await page.getByRole("radio", { name: "أنثى" }).check();
    // Only while the shop has published its terms or its privacy policy.
    const consent = page.getByRole("checkbox", { name: /^أوافق على/ });
    if (await consent.count()) await consent.check();
    await press(page, "أنشئي حسابكِ");
    await expect(page).toHaveURL(new RegExp(`${shelf.path}(\\?|$)`));
    await expect(title(page, name)).toBeVisible();
    await expect(bagIcon(page)).toHaveAccessibleName("الحقيبة ١");
  });

  await test.step("she is a customer now, with the lists of the guest", async () => {
    const names = await cookieNames(phoneContext);
    expect(names).toEqual(expect.arrayContaining(["dk_access", "dk_refresh", "dk_session"]));
    expect(names).not.toContain("guest_id");
    expect(await lists(phoneContext)).toEqual({
      favorites: [shelf.id],
      cart: [{ variantId: shelf.variantId, quantity: 1 }],
      isCustomer: true,
    });
    await page.getByRole("button", { name: "القائمة" }).click();
    await expect(page.getByRole("link", { name: "حسابي" })).toBeVisible();
  });

  const desktop = await browser.newContext({
    ...devices["Desktop Chrome"],
    colorScheme: "light",
    baseURL: storefront,
  });
  const later = await desktop.newPage();

  await test.step("in a second browser, two more pieces join her bag when she signs in", async () => {
    const added = await desktop.request.post(`${storefront}/api/v1/cart/items`, {
      data: { variantId: shelf.variantId, quantity: 2 },
    });
    expect(added.ok(), await added.text()).toBe(true);
    await later.goto("/ar/login?returnTo=%2Far%2Fcart");
    await phoneField(later).fill(phone);
    await expect(async () => {
      if (await phoneField(later).isVisible()) await press(later, "أرسلي الرمز");
      await expect(codeField(later)).toBeVisible({ timeout: 2000 });
    }).toPass(NEXT_CODE);
    await codeField(later).fill(CODE);
    await expect(later).toHaveURL(/\/ar\/cart$/);
    await expect(bagIcon(later)).toHaveAccessibleName("الحقيبة ٣");
  });

  await test.step("both browsers show the same lists", async () => {
    for (const context of [desktop, phoneContext])
      expect(await lists(context)).toMatchObject({
        favorites: [shelf.id],
        cart: [{ variantId: shelf.variantId, quantity: 3 }],
      });
    await page.reload();
    await expect(bagIcon(page)).toHaveAccessibleName("الحقيبة ٣");
  });

  await test.step("on a later visit, when her access token has ended, a piece still joins her own bag", async () => {
    await phoneContext.clearCookies({ name: "dk_access" });
    await page.reload();
    await press(page, "أضيفي إلى الحقيبة");
    await expect(bagIcon(page)).toHaveAccessibleName("الحقيبة ٤");
    const names = await cookieNames(phoneContext);
    expect(names).toContain("dk_access");
    expect(names).not.toContain("guest_id");
    expect(await lists(desktop)).toMatchObject({
      cart: [{ variantId: shelf.variantId, quantity: 4 }],
      isCustomer: true,
    });
  });

  await test.step("she logs out, and this browser shows nothing of her account", async () => {
    await page.getByRole("button", { name: "القائمة" }).click();
    await page.getByRole("link", { name: "حسابي" }).click();
    await press(page, "تسجيل الخروج");
    await expect(page).toHaveURL(/\/ar$/);
    await expect(bagIcon(page)).toHaveAccessibleName("الحقيبة");
    expect(await lists(phoneContext)).toEqual({ favorites: [], cart: [], isCustomer: false });
    expect(await page.evaluate(() => localStorage.getItem("dk-recently-viewed"))).toBeNull();
    await page.goto("/ar/account");
    await expect(page).toHaveURL(/\/ar\/login\?returnTo=%2Far%2Faccount$/);
    // Her other browser stays signed in.
    expect(await lists(desktop)).toMatchObject({ isCustomer: true });
  });

  await phoneContext.close();
  await desktop.close();
});
