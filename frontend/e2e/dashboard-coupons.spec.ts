import { expect, type Page, test } from "@playwright/test";
import { expectAccessible, expectToFitEveryWidth, toast } from "./support/admins";
import { api, makeCategory, makeProduct } from "./support/catalog";
import { dashboardUrl, signIn } from "./support/dashboard";

/** One code per run: a code can never be used twice, not even after its coupon is gone. */
const run = Date.now().toString(36).toUpperCase();
const code = `EID-${run}`;
const name = `عيد الفطر ${run}`;
const pieceName = `عباية الكوبون ${run}`;

let categoryId = 0;
let productId = 0;

test.describe.configure({ mode: "serial" });
test.use({ baseURL: dashboardUrl });

test.beforeAll(async ({ browser }) => {
  const page = await browser.newPage({ baseURL: dashboardUrl });
  await signIn(page);
  categoryId = await makeCategory(page, `قسم الكوبون ${run}`, `Coupon category ${run}`, false);
  productId = await makeProduct(
    page,
    categoryId,
    { ar: pieceName, en: `Coupon abaya ${run}` },
    { stock: 5, picture: true, publish: true, price: 900 },
  );
  await page.close();
});

test.afterAll(async ({ browser }) => {
  const page = await browser.newPage({ baseURL: dashboardUrl });
  await signIn(page);
  expect((await api(page, "DELETE", `/products/${productId}`)).ok()).toBe(true);
  expect((await api(page, "DELETE", `/categories/${categoryId}`)).ok()).toBe(true);
  await page.close();
});

const field = (page: Page, label: string) =>
  page.getByRole("textbox", { name: label, exact: true });
const row = (page: Page) =>
  page.getByRole("table", { name: "الكوبونات" }).getByRole("row").filter({ hasText: code });

test("she creates a coupon in Arabic and finds it in the list", async ({ page }) => {
  await signIn(page);
  await page.goto("/ar/coupons");
  await page.getByRole("link", { name: "كوبون جديد" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "كوبون جديد" })).toBeVisible();

  // The shop makes a code; then she writes her own, in small letters.
  await page.getByRole("button", { name: "إنشاء كود" }).click();
  await expect(field(page, "الكود")).toHaveValue(/^DK-[A-HJKMNP-Z2-9]{6}$/);
  await field(page, "الكود").fill(code.toLowerCase());
  await field(page, "اسم الكوبون").fill(name);
  await field(page, "نسبة الخصم (٪)").fill("١٢٠");
  await page.getByRole("button", { name: "حفظ الكوبون" }).click();
  await expect(page.getByText("النسبة يجب أن تكون بين ١ و١٠٠.")).toBeVisible();
  await expect(field(page, "نسبة الخصم (٪)")).toBeFocused();

  await field(page, "نسبة الخصم (٪)").fill("٢٠");
  await field(page, "أقصى خصم (ج.م، اختياري)").fill("300");
  await field(page, "أقل مجموع للطلب (ج.م، اختياري)").fill("1000");
  const picker = page.getByRole("combobox", { name: "منتجات مستثناة (اختياري)" });
  await picker.pressSequentially(pieceName);
  await expect(page.getByRole("option", { name: new RegExp(pieceName) })).toBeVisible();
  await picker.press("ArrowDown");
  await picker.press("Enter");
  await picker.press("Escape");
  await expect(page.getByRole("button", { name: `إزالة ${pieceName}` })).toBeVisible();
  await page.getByLabel("يبدأ في").fill("2027-04-01T00:00");
  await page.getByLabel("ينتهي في (اختياري)").fill("2027-04-05T23:59");
  await field(page, "مرات الاستخدام كلها (اختياري)").fill("500");
  await expect(page.getByTestId("coupon-summary")).toHaveText(
    /^خصم ٢٠٪ بحد أقصى ٣٠٠\sج\.م على كل المنتجات، ما عدا منتجاً واحداً، للطلبات من ١٬٠٠٠\sج\.م، من ١ أبريل ٢٠٢٧ إلى ٥ أبريل ٢٠٢٧، مرة واحدة لكل عميلة، وأول ٥٠٠ طلب فقط\.$/,
  );
  await expectAccessible(page);
  await expectToFitEveryWidth(page);

  await page.getByRole("button", { name: "حفظ الكوبون" }).click();
  await expect(toast(page, `حُفظ الكوبون ${code}.`)).toBeVisible();
  await expect(page).toHaveURL("/ar/coupons");
  await expect(row(page)).toContainText(name);
  await expect(row(page)).toContainText("مجدول");
  await expect(row(page)).toContainText("٠ من ٥٠٠");
  await expectAccessible(page);
  await expectToFitEveryWidth(page);

  // By its code in any case, and under its own status only.
  await page.getByRole("searchbox", { name: "بحث", exact: true }).fill(code.toLowerCase());
  await expect(page).toHaveURL(new RegExp(`\\?q=${code.toLowerCase()}$`));
  await expect(row(page)).toBeVisible();
  await page.getByRole("button", { name: "سارٍ", exact: true }).click();
  await expect(page.getByText("لا توجد كوبونات مطابقة.")).toBeVisible();
});

test("a code that is taken is refused at its field", async ({ page }) => {
  await signIn(page);
  await page.goto("/ar/coupons/new");
  await field(page, "الكود").fill(code);
  await field(page, "اسم الكوبون").fill(name);
  await page.getByRole("radio", { name: "شحن مجاني" }).check();
  await page.getByRole("button", { name: "حفظ الكوبون" }).click();
  await expect(page.getByText("الكود مستخدم بالفعل.")).toBeVisible();
  await expect(field(page, "الكود")).toBeFocused();
});
