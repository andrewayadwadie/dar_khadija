import { type Browser, type BrowserContext, expect, type Page, test } from "@playwright/test";
import { addAdmin, adminsPage, finishedSignIn, sidebar } from "./support/admins";
import { read } from "./support/catalog";
import { asOwner, BRAND, fillIn, received, saveStore } from "./support/contact";
import { newPhone, storefront } from "./support/customer";
import { dashboardUrl, signIn } from "./support/dashboard";
import { dashboardLink, theEmailWith } from "./support/mailbox";
import { blockTurnstile, replaceTurnstile } from "./support/turnstile";

test.beforeAll(({ browser }) =>
  asOwner(browser, (page) =>
    saveStore(page, {
      contact: {
        brandEmail: BRAND,
        addressAr: null,
        addressEn: null,
        mapUrl: null,
        workingHoursAr: null,
        workingHoursEn: null,
      },
      phones: [],
      socialLinks: [],
    }),
  ),
);

/** WhatsApp itself is never asked for anything. */
const withoutWhatsApp = (page: Page) =>
  page
    .context()
    .route("https://wa.me/**", (route) =>
      route.fulfill({ contentType: "text/html", body: "<title>WhatsApp</title>" }),
    );

const status = (page: Page) => page.getByRole("combobox", { name: "الحالة" });
const inMain = (page: Page) => page.getByRole("main");
const search = (page: Page) => inMain(page).getByRole("searchbox");
const row = (page: Page, name: string) => inMain(page).getByRole("row").filter({ hasText: name });

/** A shopper's message about a complaint. `prepare` decides how the check for bots goes in her browser. */
async function write(
  browser: Browser,
  prepare: (context: BrowserContext) => Promise<unknown>,
  { digits, name }: { digits: string; name: string },
) {
  const page = await browser.newPage({ baseURL: storefront });
  await prepare(page.context());
  await page.goto("/ar/contact");
  await fillIn(page, `0${digits}`, "وصل الفستان بمقاس آخر\nأريد تبديله", name);
  await page.getByRole("button", { name: "إرسال الرسالة" }).click();
  await expect(received(page)).toBeVisible();
  await page.close();
}

async function find(page: Page, words: string) {
  await search(page).fill(words);
  await search(page).press("Enter");
}

test("a message is found by its phone, answered by one admin only, and finished (US2)", async ({
  browser,
}) => {
  test.setTimeout(150_000);
  const digits = newPhone();
  const name = `هدى ${digits}`;

  await write(browser, (context) => replaceTurnstile(context, "passes"), { digits, name });

  const page = await browser.newPage({ baseURL: dashboardUrl });
  await withoutWhatsApp(page);
  await signIn(page);
  const me = (await read<{ fullName: string }>(page, "/auth/me")).fullName;

  await test.step("it is new in the menu and in the list", async () => {
    const entry = sidebar(page).getByRole("link", { name: /^الرسائل .*جديدة|^الرسائل .*جديدتان/ });
    await expect(entry).toBeVisible();
    await entry.click();
    await expect(page).toHaveURL("/ar/messages");
    await expect(row(page, name)).toContainText("غير مقروءة");
    await expect(row(page, name).getByText("جديدة", { exact: true })).toBeVisible();
    await expect(row(page, name)).not.toContainText("لم يتم التحقق");
  });

  await test.step("found by phone and answered in under 20 seconds (SC-003)", async () => {
    const start = Date.now();
    await find(page, `0${digits}`);
    await expect(inMain(page).getByRole("row")).toHaveCount(2);
    await page.getByRole("link", { name: `رسالة من ${name}، شكوى` }).click();
    const opening = page.waitForEvent("popup");
    await page.getByRole("link", { name: "الرد على واتساب" }).click();
    const chat = await opening;
    expect(Date.now() - start).toBeLessThan(20_000);
    await chat.waitForURL(`https://wa.me/20${digits}?text=**`);
    await chat.close();
    await expect(page.getByText("الرسالة معكِ الآن")).toBeVisible();
    await expect(status(page)).toHaveValue("InProgress");
    // Neither her phone nor her name was in an address of the dashboard.
    expect(page.url()).toMatch(/\/ar\/messages\/\d+$/);
  });

  await test.step("the email about it links to it", async () => {
    const link = dashboardLink(await theEmailWith(page.request, `20${digits}`));
    const { pathname } = new URL(page.url());
    await page.goto(new URL(link).pathname);
    await expect(page).toHaveURL(pathname);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(`رسالة من ${name}`);
    await expect(page.getByText(/^أُرسلت بالبريد في/)).toBeVisible();
  });

  await page.goto(adminsPage);
  const account = await addAdmin(page, "موظف طلبات");
  const colleague = await finishedSignIn(browser, account);
  await withoutWhatsApp(colleague);

  await test.step("a second admin sees who has it, and does not take it away", async () => {
    await colleague.goto("/ar/messages");
    await find(colleague, `0${digits}`);
    await expect(row(colleague, name)).toContainText("قيد المتابعة");
    await expect(row(colleague, name)).toContainText(me);
    await expect(row(colleague, name)).not.toContainText("غير مقروءة");
    await colleague.getByRole("link", { name: `رسالة من ${name}، شكوى` }).click();
    await expect(colleague.getByText(/اتفقا على الرد أولاً/)).toContainText(me);
    const opening = colleague.waitForEvent("popup");
    await colleague.getByRole("link", { name: "الرد على واتساب" }).click();
    await (await opening).close();
    await expect(inMain(colleague).getByText(/^المسؤول:/)).toContainText(me);
  });

  await test.step("what the first one saves meanwhile is not overwritten", async () => {
    await page.goto(new URL(colleague.url()).pathname);
    await status(page).selectOption({ label: "تم الرد" });
    await expect(page.getByText("تم تغيير الحالة")).toBeVisible();

    const note = colleague.getByRole("textbox", { name: "ملاحظة الإدارة" });
    await note.fill("تنتظر المقاس الجديد");
    await colleague.getByRole("button", { name: "حفظ الملاحظة" }).click();
    await expect(colleague.getByText(/^تغيّرت هذه الرسالة/)).toBeVisible();
    await colleague.getByRole("button", { name: "إعادة تحميل الرسالة" }).click();
    await expect(status(colleague)).toHaveValue("Replied");
    await expect(note).toHaveValue("تنتظر المقاس الجديد");
    await colleague.getByRole("button", { name: "حفظ الملاحظة" }).click();
    await expect(colleague.getByText("تم حفظ الملاحظة")).toBeVisible();
    await page.reload();
    await expect(page.getByRole("textbox", { name: "ملاحظة الإدارة" })).toHaveValue(
      "تنتظر المقاس الجديد",
    );
  });

  await test.step("as spam it is only in its own list, and it can come back", async () => {
    await status(page).selectOption({ label: "مزعجة" });
    await expect(page.getByText(/^نُقلت إلى الرسائل المزعجة/)).toBeVisible();
    await expect(page.getByRole("link", { name: "الرد على واتساب" })).toHaveCount(0);

    await page.goto("/ar/messages");
    await find(page, `0${digits}`);
    await expect(page.getByText("لا توجد رسائل مطابقة")).toBeVisible();
    await page.getByRole("button", { name: /^مزعجة/ }).click();
    await expect(page).toHaveURL("/ar/messages?status=Spam");
    await expect(page.getByText(/تُحذف تلقائياً بعد ٣٠ يوماً/)).toBeVisible();
    await page.getByRole("link", { name: `رسالة من ${name}، شكوى` }).click();
    await page.getByRole("button", { name: "ليست رسالة مزعجة" }).click();
    await expect(page.getByText("عادت الرسالة إلى الجديدة")).toBeVisible();
    await expect(status(page)).toHaveValue("New");
    await expect(page.getByText("لم يتابعها أحد بعد")).toBeVisible();
  });

  await colleague.context().close();
  await page.close();
});

test("a message that nobody could check says so in the list and on its page (US3)", async ({
  browser,
}) => {
  const digits = newPhone();
  const name = `هدى ${digits}`;
  await write(browser, blockTurnstile, { digits, name });

  const page = await browser.newPage({ baseURL: dashboardUrl });
  await signIn(page);
  await page.goto("/ar/messages");
  await find(page, `0${digits}`);
  await expect(row(page, name).getByText("لم يتم التحقق", { exact: true })).toBeVisible();
  await page.getByRole("link", { name: `رسالة من ${name}، شكوى` }).click();
  await expect(page.getByText("لم يتم التحقق", { exact: true })).toBeVisible();
  await expect(page.getByText("لم يكتمل التحقق من المرسِلة، فقد تكون رسالة آلية.")).toBeVisible();
  await expect(page.getByRole("link", { name: "الرد على واتساب" })).toBeVisible();
  await page.close();
});
