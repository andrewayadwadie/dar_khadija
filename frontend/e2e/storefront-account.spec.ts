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
import { fillBag, openShop, orderBag, saveAddress } from "./support/orders";
import { deliverToTwo } from "./support/shipping";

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

test("she follows her order, cancels it, and keeps her account while another is open (011, US2)", async ({
  browser,
}) => {
  test.setTimeout(150_000);
  const shop = await openShop(browser, { "فستان سهرة": 300 });
  const dress = shop.piece("فستان سهرة");
  const context = await mobile(browser);
  await registerCustomer(context, newPhone(), "هدى سالم");
  await saveAddress(context, "المنزل");
  await fillBag(context, [[dress, 2]]);
  const number = await orderBag(context);
  const page = await context.newPage();
  const steps = page.getByRole("list", { name: "حالة الطلب" }).getByRole("listitem");

  await test.step("the order is in her account, still pending", async () => {
    await page.goto("/ar/account");
    await page.getByRole("link", { name: "طلباتي" }).click();
    const card = page.getByRole("listitem").filter({ hasText: number });
    await expect(card).toContainText("بانتظار التأكيد");
    await expect(card).toContainText("قطعتان");
    await card.getByRole("link").click();
    await expect(page.getByRole("heading", { level: 1 })).toContainText(number);
    await expect(page.getByRole("link", { name: "طلباتي" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    await expect(steps).toHaveCount(5);
    await expect(steps.first()).toHaveAttribute("aria-current", "step");
    expect(await shop.stock(dress.name)).toBe(18);
  });

  await test.step("she cancels it with a reason, and its pieces are back in stock", async () => {
    await press(page, "ألغي الطلب");
    const dialog = page.getByRole("dialog", { name: "هل تريدين إلغاء هذا الطلب؟" });
    await dialog.getByRole("combobox", { name: "ما سبب الإلغاء؟" }).selectOption("غيّرت رأيي");
    await dialog.getByRole("button", { name: "تأكيد الإلغاء" }).click();
    await expect(steps).toHaveCount(2);
    await expect(steps.last()).toContainText("ملغي");
    await expect(page.getByRole("heading", { name: "حالة الطلب" })).toBeFocused();
    await expect(page.getByRole("button", { name: "ألغي الطلب" })).toHaveCount(0);
    expect(await shop.stock(dress.name)).toBe(20);
    await page.reload();
    await expect(steps.last()).toContainText("ملغي");
  });

  await test.step("while another order is open, her account cannot be deleted", async () => {
    await fillBag(context, [[dress, 1]]);
    const open = await orderBag(context);
    await page.goto("/ar/account");
    await press(page, "احذفي الحساب");
    await press(page, "أرسلي رمز التأكيد");
    await expect(page.getByText(/^ما زال لديكِ طلب لم يكتمل/)).toBeVisible();
    await expect(codeField(page)).toHaveCount(0);
    await page.locator("section").getByRole("link", { name: "طلباتي" }).click();
    await expect(page.getByRole("listitem").filter({ hasText: open })).toBeVisible();
    expect(await lists(context)).toMatchObject({ isCustomer: true });
  });

  await context.close();
  await shop.close();
});

test("she saves her addresses and chooses the default", async ({ browser }) => {
  test.setTimeout(90_000);
  const shop = await deliverToTwo(browser);
  const context = await mobile(browser);
  try {
    await registerCustomer(context, newPhone(), "هدى سمير");
    const page = await context.newPage();
    const saved = () =>
      page
        .getByRole("main")
        .getByRole("listitem")
        .filter({ has: page.getByRole("heading") });
    const address = (name: string) => page.getByRole("listitem", { name, exact: true });
    const names = (...expected: string[]) =>
      expect(saved().getByRole("heading")).toHaveText(expected);
    const field = (name: string) => page.getByRole("textbox", { name, exact: true });
    /** What she pressed is gone after a change, so the focus goes to the address it was about. */
    const isAt = (name: string) => expect(address(name).getByRole("heading")).toBeFocused();

    await test.step("her account leads to an empty list", async () => {
      await page.goto("/ar/account");
      await page.getByRole("link", { name: "عناويني" }).click();
      await expect(page.getByRole("heading", { level: 1, name: "عناويني" })).toBeVisible();
      await expect(page.getByText("لا توجد عناوين محفوظة")).toBeVisible();
    });

    await test.step("what is missing is said at its field", async () => {
      await press(page, "أضيفي عنواناً");
      await press(page, "احفظي العنوان");
      const governorate = page.getByRole("combobox", { name: "المحافظة" });
      await expect(governorate).toBeFocused();
      await expect(governorate.getByRole("option")).toHaveText([
        "اختاري المحافظة",
        "القاهرة",
        "الجيزة",
      ]);
      await expect(page.getByText("اكتبي المدينة")).toBeVisible();
    });

    await test.step("the first address is the default", async () => {
      await page.getByRole("combobox", { name: "المحافظة" }).selectOption("القاهرة");
      await field("المدينة").fill("مدينة نصر");
      await field("الشارع").fill("شارع الطيران");
      await field("رقم العمارة أو الفيلا").fill("١٢");
      await field("اسم العنوان (اختياري)").fill("المنزل");
      await field("رقم موبايل آخر (اختياري)").fill("01198765432");
      await press(page, "احفظي العنوان");
      await expect(page.getByText("تم حفظ العنوان")).toBeVisible();
      await expect(address("المنزل").getByText("العنوان الأساسي")).toBeVisible();
      await expect(address("المنزل").getByText("+20 11 9876 5432")).toBeVisible();
    });

    await test.step("she makes the second one the default", async () => {
      await press(page, "أضيفي عنواناً");
      await page.getByRole("combobox", { name: "المحافظة" }).selectOption("الجيزة");
      await field("المدينة").fill("الدقي");
      await field("الشارع").fill("شارع التحرير");
      await field("رقم العمارة أو الفيلا").fill("7");
      await field("اسم العنوان (اختياري)").fill("العمل");
      await press(page, "احفظي العنوان");
      await names("المنزل", "العمل");
      await isAt("العمل");
      await press(page, "اجعليه الأساسي: العمل");
      await names("العمل", "المنزل");
      await isAt("العمل");
      await page.reload();
      await names("العمل", "المنزل");
      await expect(address("العمل").getByText("العنوان الأساسي")).toBeVisible();
    });

    await test.step("she changes one", async () => {
      await press(page, "عدّلي العمل");
      await expect(field("الشارع")).toHaveValue("شارع التحرير");
      await field("الدور (اختياري)").fill("3");
      await press(page, "احفظي العنوان");
      await expect(address("العمل").getByText("الدور 3")).toBeVisible();
    });

    await test.step("an address stays when the shop stops delivering there", async () => {
      await shop.stopCairo();
      await page.reload();
      await expect(address("المنزل").getByText(/لا نوصّل إلى القاهرة حالياً/)).toBeVisible();
      await expect(address("العمل").getByText(/لا نوصّل/)).toHaveCount(0);
    });

    await test.step("nothing is deleted before she confirms", async () => {
      await press(page, "احذفي العمل");
      await page.getByRole("dialog").getByRole("button", { name: "إلغاء" }).click();
      await expect(page.getByRole("button", { name: "احذفي العمل" })).toBeFocused();
      await names("العمل", "المنزل");
    });

    await test.step("without the default, the first is the default again", async () => {
      await press(page, "احذفي العمل");
      await page
        .getByRole("dialog", { name: "حذف العنوان" })
        .getByRole("button", { name: "احذفي العنوان" })
        .click();
      await expect(page.getByText("تم حذف العنوان")).toBeVisible();
      await names("المنزل");
      await isAt("المنزل");
      await expect(address("المنزل").getByText("العنوان الأساسي")).toBeVisible();
    });
  } finally {
    await context.close();
    await shop.restore();
  }
});

for (const [locale, entries] of [
  ["ar", ["بياناتي", "طلباتي", "مفضلتي", "عناويني"]],
  ["en", ["Profile", "Orders", "Favourites", "Addresses"]],
] as const) {
  test(`every entry of her account opens its page (${locale})`, async ({ browser }) => {
    const context = await mobile(browser);
    await registerCustomer(context, newPhone(), "نور خالد");
    const page = await context.newPage();
    const nav = page.getByRole("navigation", { name: { ar: "حسابي", en: "My account" }[locale] });

    await page.goto(`/${locale}/account`);
    await expect(nav.getByRole("link")).toHaveText([...entries]); // Reviews join with 013.
    for (const entry of entries) {
      await nav.getByRole("link", { name: entry }).click();
      await expect(page.getByRole("heading", { level: 1, name: entry })).toBeVisible();
      await expect(nav.getByRole("link", { name: entry })).toHaveAttribute("aria-current", "page");
    }

    await test.step("the menu and the footer lead to her orders", async () => {
      const orders = page.getByRole("heading", { level: 1, name: entries[1] });
      await page.goto(`/${locale}`);
      await page.getByRole("button", { name: { ar: "القائمة", en: "Menu" }[locale] }).click();
      await page
        .getByRole("dialog")
        .getByRole("link", { name: { ar: "طلباتي", en: "My orders" }[locale] })
        .click();
      await expect(orders).toBeVisible();
      await page.goto(`/${locale}`);
      const footer = page.getByRole("contentinfo");
      // On a phone the links are folded away.
      await footer.locator("summary", { hasText: { ar: "المساعدة", en: "Help" }[locale] }).click();
      await footer
        .getByRole("link", { name: { ar: "تتبّعي طلبك", en: "Track your order" }[locale] })
        .click();
      await expect(orders).toBeVisible();
    });
    await context.close();
  });
}
