import { expect, type Page, test } from "@playwright/test";
import { adminsPage, addAdmin, expectAccessible, finishedSignIn, sidebar } from "./support/admins";
import { dashboardUrl, signIn } from "./support/dashboard";

/** On the real API: a Manager made by the Owner, and an OrdersStaff. */
test.use({ baseURL: dashboardUrl });

const store = "/ar/settings/store";

/** A real PNG, so that only her role can be the reason for a refusal. */
const onePixel = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=",
  "base64",
);

/** Each tab, and a field on it that shows a saved value. */
const tabs = [
  { path: "/contact", field: "البريد الإلكتروني للبراند" },
  { path: "/shipping", field: /^حد تنبيه/ },
  { path: "/announcement", field: "النص بالعربي" },
  { path: "/seo", field: "العنوان بالعربي" },
] as const;

/** Every way to change something, by its name. None may be on a tab she can only look at. */
async function expectNothingToChange(page: Page) {
  await expect(page.getByRole("status").filter({ hasText: "عرض فقط" })).toBeVisible();
  for (const name of [
    /^حفظ/,
    /^نشر$/,
    /^تجاهل/,
    /^إضافة/,
    /^حذف/,
    /^تغيير مكان/,
    /^إزالة الصورة/,
  ]) {
    await expect(page.getByRole("button", { name })).toHaveCount(0);
  }
  await expect(page.locator("input[type=file]")).toHaveCount(0);
  for (const control of await page.getByRole("checkbox").or(page.getByRole("switch")).all()) {
    await expect(control).toBeDisabled();
  }
}

test("a Manager sees every settings tab and can change nothing", async ({ page, browser }) => {
  await signIn(page);
  await page.goto(adminsPage);
  const manager = await addAdmin(page, "مدير");
  const hers = await finishedSignIn(browser, manager);

  await expect(sidebar(hers).getByRole("link", { name: /إعدادات الموقع/ })).toContainText("عرض");

  for (const { path, field } of tabs) {
    await hers.goto(`${store}${path}`);
    const input = hers.getByLabel(field, { exact: typeof field === "string" });
    await expect(input).toBeVisible();
    await expect(input).not.toBeEditable();
    await expectNothingToChange(hers);
  }

  // The governorates can still be searched and filtered; that changes nothing.
  await hers.goto(`${store}/shipping`);
  await hers.getByRole("searchbox", { name: "بحث عن محافظة" }).fill("الجيزة");
  await expect(hers.getByRole("group", { name: "الجيزة" })).toBeVisible();

  // The home sections open their settings to be read.
  await hers.goto(`${store}/home-sections`);
  await expectNothingToChange(hers);
  await expect(hers.getByRole("button", { name: /^(إظهار|إخفاء)/ })).toHaveCount(0);
  await hers.getByRole("button", { name: "عرض إعدادات الواجهة الرئيسية" }).click();
  const drawer = hers.getByRole("dialog", { name: "إعدادات الواجهة الرئيسية" });
  await expect(drawer.getByLabel("العنوان بالعربي")).not.toBeEditable();
  await expect(drawer.locator("input[type=file]")).toHaveCount(0);
  await drawer.getByRole("button", { name: "إغلاق" }).last().click();
  await expect(drawer).toBeHidden();

  // A page's draft can be read, in both languages, but not changed or published.
  await hers.goto(`${store}/pages/about`);
  const text = hers.getByRole("textbox", { name: "المحتوى" });
  await expect(text).toHaveAttribute("contenteditable", "false");
  await expect(hers.getByLabel("عنوان الصفحة")).not.toBeEditable();
  await expect(hers.getByRole("toolbar")).toHaveCount(0);
  await expectNothingToChange(hers);
  await hers.getByRole("radio", { name: /English/ }).click();
  await expect(hers.getByLabel("عنوان الصفحة")).not.toBeEditable();

  await hers.goto(`${store}/contact`);
  await expect(hers.getByLabel("البريد الإلكتروني للبراند")).toBeVisible();
  await expectAccessible(hers);

  // The API refuses every write, whatever the page shows.
  const renewal = await hers.request.post("/api/v1/admin/auth/refresh", {
    headers: { Origin: dashboardUrl },
  });
  const { accessToken } = (await renewal.json()) as { accessToken: string };
  const headers = { Authorization: `Bearer ${accessToken}`, Origin: dashboardUrl };
  for (const [method, path] of [
    ["PUT", "/settings/contact"],
    ["PUT", "/settings/shipping"],
    ["PUT", "/settings/announcement"],
    ["PUT", "/settings/seo"],
    ["PUT", "/home-sections"],
    ["PUT", "/pages/about/draft"],
    ["POST", "/pages/about/publish"],
  ] as const) {
    const response = await hers.request.fetch(`/api/v1/admin${path}`, {
      method,
      headers,
      data: {},
    });
    expect(response.status(), `${method} ${path}`).toBe(403);
  }
  // A JSON body would be turned away for its type before her role is checked.
  const upload = await hers.request.post("/api/v1/admin/uploads/images", {
    headers,
    multipart: { file: { name: "a.png", mimeType: "image/png", buffer: onePixel } },
  });
  expect(upload.status(), "POST /uploads/images").toBe(403);
  // Reading is hers.
  const read = await hers.request.get("/api/v1/admin/pages/about", { headers });
  expect(read.status()).toBe(200);

  await hers.context().close();
});

test("an OrdersStaff gets the no-access page on every settings tab", async ({ page, browser }) => {
  await signIn(page);
  await page.goto(adminsPage);
  const staff = await addAdmin(page, "موظف طلبات");
  const hers = await finishedSignIn(browser, staff);

  const asked: string[] = [];
  hers.on("request", (request) => asked.push(new URL(request.url()).pathname));
  for (const path of [
    "/contact",
    "/pages/about",
    "/shipping",
    "/announcement",
    "/home-sections",
    "/seo",
  ]) {
    await hers.goto(`${store}${path}`);
    await expect(hers.getByRole("heading", { level: 1 })).toHaveText(
      "ليس لديك صلاحية لفتح هذه الصفحة",
    );
    await expect(hers.getByText("صفحة إعدادات الموقع متاحة للمالك والمدير فقط.")).toBeVisible();
  }
  expect(asked).not.toContain("/api/v1/admin/settings");
  expect(asked).not.toContain("/api/v1/admin/home-sections");
  expect(asked).not.toContain("/api/v1/admin/pages/about");

  await hers.context().close();
});
