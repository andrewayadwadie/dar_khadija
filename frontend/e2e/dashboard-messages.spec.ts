import { type Browser, type BrowserContext, expect, type Page, test } from "@playwright/test";
import type { components } from "../packages/api-client/src/schema";
import {
  addAdmin,
  adminsPage,
  expectAccessibleOnEveryScreen,
  finishedSignIn,
  sidebar,
} from "./support/admins";
import { api, read } from "./support/catalog";
import { asOwner, BRAND, fillIn, received, saveStore } from "./support/contact";
import { newPhone, storefront } from "./support/customer";
import { dashboardUrl, signIn } from "./support/dashboard";
import { tabStops } from "./support/keyboard";
import { dashboardLink, theEmailWith } from "./support/mailbox";
import { blockTurnstile, replaceTurnstile } from "./support/turnstile";

type Message = components["schemas"]["AdminMessageView"];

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

const status = (page: Page, label = "الحالة") => page.getByRole("combobox", { name: label });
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
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(`رسالة من ${name}`);
  await expect(page.getByText("لم يتم التحقق", { exact: true })).toBeVisible();
  await expect(page.getByText("لم يكتمل التحقق من المرسِلة، فقد تكون رسالة آلية.")).toBeVisible();
  await expect(page.getByRole("link", { name: "الرد على واتساب" })).toBeVisible();
  await page.close();
});

const inboxText = {
  ar: {
    table: "الرسائل",
    emailsFail: "الرسائل لا تصل إلى البريد حالياً",
    search: "ابحثي برقم الطلب أو الهاتف أو الاسم",
    all: /^الكل/,
    row: (name: string) => `رسالة من ${name}، مشكلة في طلب`,
    reply: "الرد على واتساب",
    call: "اتصال",
    order: "لا يوجد طلب بهذا الرقم.",
    taken: "الرسالة معكِ الآن",
    colleague: "هذه الرسالة مع سلمى حسن.",
    otherPhone: /^هاتف الرسالة ليس على هذا الطلب/,
    notEmailed: "تعذّر إرسالها بالبريد",
    status: "الحالة",
    note: "ملاحظة الإدارة",
    save: "حفظ الملاحظة",
    stale: /تغيّرت هذه الرسالة/,
    reload: "إعادة تحميل الرسالة",
    handledBy: /^المسؤول:/,
    notSpam: "ليست رسالة مزعجة",
    newAgain: "لم يتابعها أحد بعد",
  },
  en: {
    table: "Messages",
    emailsFail: "Messages are not getting through to your email",
    search: "Search by order number, phone or name",
    all: /^All/,
    row: (name: string) => `Message from ${name}, Problem with an order`,
    reply: "Reply on WhatsApp",
    call: "Call",
    order: "There is no order with this number.",
    taken: "You have this message now",
    colleague: "سلمى حسن has this message.",
    otherPhone: /^The phone on this message is neither/,
    notEmailed: "Could not be emailed",
    status: "Status",
    note: "Admin note",
    save: "Save note",
    stale: /This message changed/,
    reload: "Reload message",
    handledBy: /^Handled by/,
    notSpam: "Not spam",
    newAgain: "Nobody has taken it yet",
  },
} as const;

// Arabic and light first, as everywhere; then English, then dark.
for (const [locale, colorScheme] of [
  ["ar", "light"],
  ["en", "light"],
  ["ar", "dark"],
  ["en", "dark"],
] as const)
  test(`the messages work from the keyboard and fit every width, ${locale} ${colorScheme}`, async ({
    browser,
    playwright,
  }) => {
    test.slow();
    const text = inboxText[locale];
    const digits = newPhone();
    const name = `منى ${digits}`;
    const guest = await playwright.request.newContext();
    const sent = await guest.post(`${storefront}/api/v1/contact?lang=${locale}`, {
      data: {
        sendKey: crypto.randomUUID(),
        name,
        phone: `0${digits}`,
        type: "OrderIssue",
        orderNumber: "DK-000000-0000",
        message: `وصل الطلب ناقصاً قطعة.\nhttps://dar-khadija.example/${"dress-".repeat(12)}`,
      },
    });
    expect(sent.ok(), await sent.text()).toBe(true);
    await guest.dispose();

    const context = await browser.newContext({
      baseURL: dashboardUrl,
      viewport: { width: 1280, height: 900 },
      colorScheme,
      reducedMotion: "reduce",
    });
    const page = await context.newPage();
    await withoutWhatsApp(page);
    await signIn(page);
    const main = inMain(page);
    const button = (called: string) => main.getByRole("button", { name: called, exact: true });
    const opener = main.getByRole("link", { name: text.row(name) });

    await test.step("the list, while emails fail", async () => {
      await page.route("**/api/v1/admin/messages/counts", async (route) => {
        const response = await route.fetch();
        await route.fulfill({
          response,
          json: { ...((await response.json()) as object), emailsFail: true },
        });
      });
      await page.goto(`/${locale}/messages`);
      await expect(page.locator("html")).toHaveAttribute("data-theme", colorScheme);
      await expect(main.getByRole("table", { name: text.table })).toBeVisible();
      await expect(main.getByRole("status").filter({ hasText: text.emailsFail })).toBeVisible();
      await expect(opener).toBeVisible();
      await expectAccessibleOnEveryScreen(page);
      await main.getByRole("button", { name: text.all }).focus();
      const stops = (await tabStops(page, 12)).join(" | ");
      expect(stops).toContain(text.search);
      expect(stops).toContain(text.row(name));
    });

    await test.step("a new message, answered with the keyboard", async () => {
      await opener.focus();
      await page.keyboard.press("Enter");
      await expect(main.getByText(text.order)).toBeVisible();
      await expectAccessibleOnEveryScreen(page);
      const reply = main.getByRole("link", { name: text.reply });
      await reply.focus();
      const opening = page.waitForEvent("popup");
      await page.keyboard.press("Enter");
      await (await opening).close();
      await expect(main.getByText(text.taken)).toBeVisible();
      await expect(reply).toBeFocused();
      expect(await tabStops(page, 4)).toEqual([text.call, text.status, text.note, text.save]);
      await expectAccessibleOnEveryScreen(page);
    });

    const id = Number(new URL(page.url()).pathname.split("/").at(-1));
    await test.step("it changed meanwhile", async () => {
      const { version } = await read<Message>(page, `/messages/${id}`);
      const closed = await api(page, "PUT", `/messages/${id}/status`, {
        status: "Closed",
        version,
      });
      expect(closed.ok(), await closed.text()).toBe(true);
      await main.getByRole("textbox", { name: text.note }).fill("تنتظر القطعة");
      await button(text.save).focus();
      await page.keyboard.press("Enter");
      await expect(main.getByRole("alert").filter({ hasText: text.stale })).toBeVisible();
      await expectAccessibleOnEveryScreen(page);
      await button(text.reload).focus();
      await page.keyboard.press("Enter");
      // The button is gone, so the focus goes to what it did.
      await expect(main.getByText(text.handledBy)).toBeFocused();
      await expect(status(page, text.status)).toHaveValue("Closed");
    });

    await test.step("as spam, and back with the keyboard", async () => {
      await status(page, text.status).focus();
      await status(page, text.status).selectOption("Spam");
      await expect(main.getByText(text.handledBy)).toBeFocused();
      await expect(button(text.notSpam)).toBeVisible();
      await expectAccessibleOnEveryScreen(page);
      await button(text.notSpam).focus();
      await page.keyboard.press("Enter");
      await expect(main.getByText(text.newAgain)).toBeFocused();
    });

    await test.step("a colleague has it, nobody could check it and its email was given up", async () => {
      const message = await read<Message>(page, `/messages/${id}`);
      await page.route(`**/api/v1/admin/messages/${id}/read`, (route) =>
        route.fulfill({
          json: {
            ...message,
            status: "InProgress",
            isChecked: false,
            handledBy: "سلمى حسن",
            handledAt: message.sentAt,
            internalNote: "اتصلت بها صباحاً",
            email: { state: "Failed", sentAt: null },
            order: { id: 1, number: "DK-261223-4821", isOfAnotherPhone: true },
          } satisfies Message,
        }),
      );
      await page.reload();
      await expect(main.getByText(text.colleague)).toBeVisible();
      await expect(main.getByText(text.otherPhone)).toBeVisible();
      await expect(main.getByText(text.notEmailed)).toBeVisible();
      await expectAccessibleOnEveryScreen(page);
    });

    await context.close();
  });
