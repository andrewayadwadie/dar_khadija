import { type Browser, devices, expect, type Page, test } from "@playwright/test";
import {
  CODE,
  cookieNames,
  lists,
  newPhone,
  NEXT_CODE,
  registerCustomer,
  signInCustomer,
  storefront,
} from "./support/customer";

const mobile = async (browser: Browser) =>
  browser.newContext({ ...devices["Pixel 7"], colorScheme: "light", baseURL: storefront });

const title = (page: Page) => page.getByRole("heading", { level: 1, name: "بياناتي" });
const nameField = (page: Page) => page.getByRole("textbox", { name: "الاسم الكامل" });
const codeField = (page: Page) => page.getByRole("textbox", { name: "رمز التحقق" });
const press = (page: Page, button: string) =>
  page.getByRole("button", { name: button, exact: true }).click();
const asksToSignIn = /\/ar\/login\?returnTo=%2Far%2Faccount$/;

test("she edits her details, and a new number signs her other browser out", async ({ browser }) => {
  test.setTimeout(150_000);
  const phone = newPhone();
  const next = newPhone();
  const [context, other] = [await mobile(browser), await mobile(browser)];
  await registerCustomer(context, phone, "مريم أحمد");
  const page = await context.newPage();

  await test.step("the menu leads to her details", async () => {
    await page.goto("/ar");
    await page.getByRole("button", { name: "القائمة" }).click();
    await page.getByRole("link", { name: "حسابي" }).click();
    await expect(title(page)).toBeVisible();
    await expect(nameField(page)).toHaveValue("مريم أحمد");
    await expect(page.getByRole("link", { name: "بياناتي" })).toHaveAttribute(
      "aria-current",
      "page",
    );
  });

  await test.step("what she changes is there after a reload", async () => {
    await nameField(page).fill("مريم أحمد علي");
    await page.getByRole("textbox", { name: "البريد الإلكتروني" }).fill("mariam@example.com");
    await page.getByRole("combobox", { name: "السنة" }).selectOption("1999");
    await page.getByRole("radio", { name: "English" }).check();
    await press(page, "احفظي التغييرات");
    await expect(page.getByText("تم حفظ بياناتكِ")).toBeVisible();
    await page.reload();
    await expect(nameField(page)).toHaveValue("مريم أحمد علي");
    await expect(page.getByRole("textbox", { name: "البريد الإلكتروني" })).toHaveValue(
      "mariam@example.com",
    );
    await expect(page.getByRole("combobox", { name: "السنة" })).toHaveValue("1999");
    await expect(page.getByRole("radio", { name: "English" })).toBeChecked();
  });

  const later = await other.newPage();
  await test.step("a second browser signs in to the same account", async () => {
    await signInCustomer(other, phone);
    await later.goto("/ar/account");
    await expect(nameField(later)).toHaveValue("مريم أحمد علي");
  });

  await test.step("the code goes to the new number, and is still asked for after a reload", async () => {
    await press(page, "غيّري الرقم");
    await page.getByRole("textbox", { name: "رقم الموبايل الجديد" }).fill(`0${next}`);
    await press(page, "أرسلي الرمز");
    await expect(page.getByText(`+20 ${next}`)).toBeVisible();
    await page.reload();
    await codeField(page).fill(CODE);
    await expect(page.getByText(/^تم تغيير رقمكِ/)).toBeVisible();
    const shown = `+20 ${next.slice(0, 2)} ${next.slice(2, 6)} ${next.slice(6)}`;
    await expect(page.getByText(shown)).toBeVisible();
  });

  await test.step("this browser stays signed in, the other one is asked to sign in", async () => {
    await page.reload();
    await expect(nameField(page)).toHaveValue("مريم أحمد علي");
    await later.reload();
    await expect(later).toHaveURL(asksToSignIn);
    expect(await lists(other)).toMatchObject({ isCustomer: false });
  });

  await context.close();
  await other.close();
});

test("she deletes her account, and the same number starts anew", async ({ browser }) => {
  test.setTimeout(200_000); // Three codes for one phone: two real minutes between them.
  const phone = newPhone();
  const [context, other] = [await mobile(browser), await mobile(browser)];
  await registerCustomer(context, phone, "سلمى محمود");
  const page = await context.newPage();
  await page.goto("/ar/account");

  await test.step("she reads what is erased before a code is sent", async () => {
    await press(page, "احذفي الحساب");
    await expect(page.getByRole("alert").filter({ hasText: "الحذف نهائي" })).toBeVisible();
    await expect(async () => {
      if (!(await codeField(page).isVisible())) await press(page, "أرسلي رمز التأكيد");
      await expect(codeField(page)).toBeVisible({ timeout: 2000 });
    }).toPass(NEXT_CODE);
  });

  await test.step("the code alone deletes nothing, the button does", async () => {
    await codeField(page).fill(CODE);
    expect(await lists(context)).toMatchObject({ isCustomer: true });
    await press(page, "احذفي حسابي نهائياً");
    await expect(page).toHaveURL(/\/ar$/);
    const names = await cookieNames(context);
    expect(names.filter((name) => name.startsWith("dk_"))).toEqual([]);
    await page.goto("/ar/account");
    await expect(page).toHaveURL(asksToSignIn);
  });

  await test.step("she registers with the same number and sees nothing of the old account", async () => {
    await registerCustomer(other, phone, "سلمى الجديدة");
    const later = await other.newPage();
    await later.goto("/ar/account");
    await expect(nameField(later)).toHaveValue("سلمى الجديدة");
    await expect(later.getByRole("textbox", { name: "البريد الإلكتروني" })).toHaveValue("");
    expect(await lists(other)).toEqual({ favorites: [], cart: [], isCustomer: true });
  });

  await context.close();
  await other.close();
});
