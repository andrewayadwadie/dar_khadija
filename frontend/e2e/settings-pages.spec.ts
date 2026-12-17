import { fileURLToPath } from "node:url";
import { expect, type Page, test } from "@playwright/test";
import { expectAccessible, expectToFitEveryWidth, toast } from "./support/admins";
import { dashboardUrl, signIn } from "./support/dashboard";
import { inStore } from "./support/storefront";

/** On the real API. Each test fills its own page, and works again on a database that has been used. */
const pagesPage = `${dashboardUrl}/ar/settings/store/pages`;
const picture = fileURLToPath(
  new URL("../packages/ui/brand/logo-mark-on-white.png", import.meta.url),
);

const title = (page: Page) => page.getByLabel("عنوان الصفحة");
const body = (page: Page) => page.getByRole("textbox", { name: "المحتوى", exact: true });
const language = (page: Page, name: RegExp) => page.getByRole("radio", { name });
const saveDraft = (page: Page) => page.getByRole("button", { name: "حفظ كمسودة" });
const publish = (page: Page) => page.getByRole("button", { name: "نشر", exact: true });
const listRow = (page: Page, name: string) =>
  page.getByRole("navigation", { name: "صفحات المتجر" }).getByRole("link", { name });
const footerLink = (page: Page, name: string) =>
  page.getByRole("contentinfo").getByRole("link", { name, exact: true });

async function open(page: Page, name: string) {
  await page.goto(pagesPage);
  await listRow(page, name).click();
  await expect(page.getByRole("heading", { name, level: 2 })).toBeVisible();
  await expect(body(page)).toBeVisible();
}

async function rewrite(page: Page, text: string) {
  await body(page).click();
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.press("Delete");
  await body(page).pressSequentially(text);
}

async function fill(page: Page, texts: { ar: [string, string]; en: [string, string] }) {
  await language(page, /العربية/).check();
  await title(page).fill(texts.ar[0]);
  await rewrite(page, texts.ar[1]);
  await language(page, /English/).check();
  await title(page).fill(texts.en[0]);
  await rewrite(page, texts.en[1]);
}

async function publishNow(page: Page) {
  await publish(page).click();
  await expect(toast(page, "تم نشر الصفحة.")).toBeVisible();
  await expect(publish(page)).toBeDisabled();
}

/** As a browser does when something is copied from another program. */
async function paste(page: Page, html: string) {
  await body(page).click();
  await body(page).evaluate((element, html) => {
    const data = new DataTransfer();
    data.setData("text/html", html);
    element.dispatchEvent(
      new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true }),
    );
  }, html);
}

test.beforeEach(async ({ page }) => {
  test.slow();
  await signIn(page);
});

test("a draft waits for both languages, and then reaches the store", async ({ page, context }) => {
  const unique = String(Date.now());
  await open(page, "الشروط والأحكام");
  const store = await context.newPage();
  const isNew = (await listRow(page, "الشروط والأحكام").textContent())?.includes("غير منشورة");
  if (isNew) {
    expect((await store.goto("/ar/policies/terms"))?.status()).toBe(404);
    await expect(footerLink(store, "الشروط والأحكام")).toHaveCount(0);
  }

  await fill(page, {
    ar: [`شروط ${unique}`, "الطلب عبر المتجر موافقة على هذه الشروط."],
    en: ["", ""],
  });
  await saveDraft(page).click();
  await expect(toast(page, "تم حفظ المسودة.")).toBeVisible();
  await expect(listRow(page, "الشروط والأحكام")).toContainText("مسودة");

  await language(page, /العربية/).check();
  await publish(page).click();
  await expect(page.getByRole("alert").filter({ hasText: "لم تُنشر الصفحة" })).toBeVisible();
  await expect(language(page, /English ناقص/)).toBeChecked();
  await expect(title(page)).toBeFocused();
  await expect(title(page)).toHaveAccessibleDescription("مطلوب قبل النشر.");
  await store.goto("/ar/policies/terms");
  await expect(store.locator("main")).not.toContainText(unique);

  await title(page).fill(`Terms ${unique}`);
  await rewrite(page, "Ordering in the store means you accept these terms.");
  await publishNow(page);
  await expect(listRow(page, "الشروط والأحكام")).toHaveText("الشروط والأحكاممنشورة");

  await inStore(store, "/ar/policies/terms", async () => {
    await expect(store.getByRole("heading", { level: 1 })).toHaveText(`شروط ${unique}`);
    await expect(footerLink(store, "الشروط والأحكام")).toHaveCount(1);
  });
  await expect(store).toHaveTitle(`شروط ${unique} | دار خديجة`);
  await expect(store.locator("article")).toContainText("الطلب عبر المتجر موافقة على هذه الشروط.");
  await inStore(store, "/en/policies/terms", async () => {
    await expect(store.getByRole("heading", { level: 1 })).toHaveText(`Terms ${unique}`);
    await expect(footerLink(store, "Terms and conditions")).toHaveCount(1);
  });
});

test("what is pasted from Word arrives clean", async ({ page, context }) => {
  const unique = String(Date.now());
  await open(page, "الاستبدال والاسترجاع");
  await fill(page, { ar: ["الاستبدال", "بداية"], en: ["Exchanges", "Simple steps."] });
  await language(page, /العربية/).check();
  await rewrite(page, "");
  await paste(
    page,
    `<html xmlns:o="urn:schemas-microsoft-com:office:office"><head><style>p.MsoNormal{color:red}</style></head>
    <body><!--StartFragment--><h1 class="MsoTitle" style="mso-style:x">شروط الاستبدال ${unique}</h1>
    <p class="MsoNormal" style="color:red" onclick="alert(1)"><b>خلال</b> أسبوعين<o:p></o:p></p>
    <script>window.hacked = true</script><img src="x" onerror="window.hacked = true">
    <p><a href="javascript:window.hacked=true">اضغطي</a></p><ul><li>بالتيكت</li></ul><!--EndFragment--></body></html>`,
  );
  await expect(body(page).getByRole("heading", { level: 2 })).toHaveText(
    `شروط الاستبدال ${unique}`,
  );
  await publishNow(page);

  const store = await context.newPage();
  await inStore(store, "/ar/policies/returns", async () => {
    await expect(store.getByRole("heading", { level: 2, name: unique })).toBeVisible();
  });
  const article = store.locator("article");
  await expect(article.locator("strong")).toHaveText("خلال");
  await expect(article.getByRole("listitem")).toHaveText("بالتيكت");
  await expect(article).toContainText("اضغطي");
  await expect(article.locator("a, script, img, [style], [onclick]")).toHaveCount(0);
  expect(await store.evaluate(() => "hacked" in window)).toBe(false);
  expect(await page.evaluate(() => "hacked" in window)).toBe(false);
});

test("the about page shows its pictures and search texts", async ({ page, context }) => {
  const unique = String(Date.now());
  await open(page, "من نحن");
  await fill(page, {
    ar: ["أناقة مُفصلة لكِ", "دار خديجة متجر أزياء مصري."],
    en: ["Elegance tailored for you", "Dar Khadija is an Egyptian fashion store."],
  });
  await page.getByLabel("عنوان SEO").fill(`Our story ${unique}`);
  await language(page, /العربية/).check();
  await page.getByLabel("عنوان SEO").fill(`حكايتنا ${unique}`);
  await page.getByLabel("وصف SEO").fill("كيف بدأت دار خديجة");
  await page.getByLabel(/^(اختيار|تغيير الصورة|اختيار صورة): صورة الغلاف/).setInputFiles(picture);
  await expect(page.getByRole("button", { name: "إزالة الصورة" })).toBeVisible();

  await body(page).click();
  await page.keyboard.press("ControlOrMeta+End");
  await page.getByRole("button", { name: "صورة", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await dialog.locator('input[type="file"]').setInputFiles(picture);
  await dialog.getByLabel("وصف الصورة").fill("شعار دار خديجة");
  await expect(dialog.getByRole("button", { name: "إزالة الصورة" })).toBeVisible();
  await dialog.getByRole("button", { name: "وضع الصورة في المحتوى" }).click();
  await expect(body(page).getByRole("img", { name: "شعار دار خديجة" })).toBeVisible();
  await publishNow(page);

  const store = await context.newPage();
  await inStore(store, "/ar/about", async () => {
    await expect(store).toHaveTitle(`حكايتنا ${unique}`);
  });
  await expect(store.locator('meta[name="description"]')).toHaveAttribute(
    "content",
    "كيف بدأت دار خديجة",
  );
  const image = store.getByRole("img", { name: "شعار دار خديجة" });
  await image.scrollIntoViewIfNeeded();
  await expect
    .poll(() => image.evaluate((each: HTMLImageElement) => each.naturalWidth))
    .toBeGreaterThan(0);
  await inStore(store, "/en/about", async () => {
    await expect(store).toHaveTitle(`Our story ${unique}`);
  });

  expect((await store.goto("/ar/policies/about"))?.status(), "its only address is /about").toBe(
    404,
  );
});

test("the store's search texts are used where a page has none", async ({ page, context }) => {
  const unique = String(Date.now());
  await page.goto(`${dashboardUrl}/ar/settings/store/seo`);
  await page.getByLabel("العنوان بالعربي").fill(`دار خديجة ${unique}`);
  await page.getByLabel("العنوان بالإنجليزي").fill(`Dar Khadija ${unique}`);
  await expect(page.getByText(`دار خديجة ${unique}`)).toBeVisible();
  await page.getByRole("button", { name: "حفظ التغييرات" }).click();
  await expect(toast(page, "تم حفظ التغييرات.")).toBeVisible();

  const store = await context.newPage();
  await inStore(store, "/ar", async () => {
    await expect(store).toHaveTitle(`دار خديجة ${unique}`);
  });
  await inStore(store, "/en", async () => {
    await expect(store).toHaveTitle(`Dar Khadija ${unique}`);
  });
});

for (const colorScheme of ["light", "dark"] as const) {
  test(`is accessible and fits every width, ${colorScheme}`, async ({ page, context }) => {
    await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
    await open(page, "التوصيل والشحن");
    await fill(page, {
      // Another title each time: a page that is the same as the published one cannot be published.
      ar: [`التوصيل ${Date.now()}`, "نوصّل لكل المحافظات."],
      en: ["Delivery", "We deliver to every governorate."],
    });
    await publishNow(page);
    await expectAccessible(page);
    await expectToFitEveryWidth(page);
    await page.setViewportSize({ width: 390, height: 844 });
    await title(page).fill("");
    await publish(page).click();
    await expect(page.getByRole("alert").filter({ hasText: "لم تُنشر الصفحة" })).toBeVisible();
    await expectAccessible(page);

    const store = await context.newPage();
    await store.emulateMedia({ colorScheme, reducedMotion: "reduce" });
    for (const path of ["/ar/policies/delivery", "/ar/about"]) {
      await inStore(store, path, async () => {
        await expect(store.getByRole("heading", { level: 1 })).toBeVisible();
        await expect(store.locator("article")).toBeVisible();
      });
      await store.getByRole("contentinfo").scrollIntoViewIfNeeded();
      await expect(store.getByRole("contentinfo")).toBeInViewport();
      await expectToFitEveryWidth(store);
      await expectAccessible(store);
      await store.setViewportSize({ width: 390, height: 844 });
      await expectAccessible(store);
      await store.setViewportSize({ width: 1280, height: 720 });
    }
  });
}
