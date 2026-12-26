import { type Browser, expect, type Page, test } from "@playwright/test";
import type { components } from "../packages/api-client/src/schema";
import { api, read } from "./support/catalog";
import { newPhone, registerCustomer, storefront } from "./support/customer";
import { dashboardUrl, signIn } from "./support/dashboard";
import { emailsWith, replyLink, theEmailWith } from "./support/mailbox";
import { inStore } from "./support/storefront";

type Schemas = components["schemas"];

interface Store {
  contact: Record<
    "brandEmail" | "addressAr" | "addressEn" | "mapUrl" | "workingHoursAr" | "workingHoursEn",
    string | null
  >;
  phones: Schemas["PhoneInput"][];
  socialLinks: Schemas["SocialLinkInput"][];
}

const BRAND = "brand014@example.com";
const store: Store = {
  contact: {
    brandEmail: BRAND,
    addressAr: "١٢ شارع التحرير، الدقي، الجيزة",
    addressEn: "12 Tahrir St, Dokki, Giza",
    mapUrl: "https://maps.example.com/store",
    workingHoursAr: "يومياً من ١٠ ص إلى ١٠ م",
    workingHoursEn: "Daily, 10 am to 10 pm",
  },
  phones: [
    {
      id: null,
      labelAr: "الطلبات",
      labelEn: "Orders",
      number: "01012345678",
      isWhatsApp: true,
      isPrimaryWhatsApp: true,
    },
    {
      id: null,
      labelAr: "المحل",
      labelEn: "The shop",
      number: "+20233456789",
      isWhatsApp: false,
      isPrimaryWhatsApp: false,
    },
  ],
  socialLinks: [
    { id: null, platform: "Instagram", url: "https://instagram.com/dk014", isActive: true },
  ],
};
const nothing: Store = {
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
};

async function asOwner(browser: Browser, work: (page: Page) => Promise<void>) {
  const page = await browser.newPage({ baseURL: dashboardUrl });
  try {
    await signIn(page);
    await work(page);
  } finally {
    await page.close();
  }
}

async function save(page: Page, { contact, ...rest }: Store) {
  const { version } = (await read<Schemas["AdminSettings"]>(page, "/settings")).contact;
  const saved = await api(page, "PUT", "/settings/contact", { ...contact, ...rest, version });
  expect(saved.ok(), await saved.text()).toBe(true);
}

test.beforeAll(({ browser }) => asOwner(browser, (page) => save(page, store)));
// The other specs start from a shop with a number.
test.afterAll(({ browser }) => asOwner(browser, (page) => save(page, store)));

const visitor = (browser: Browser) =>
  browser.newContext({
    baseURL: storefront,
    viewport: { width: 390, height: 844 },
    colorScheme: "light",
  });

/** What moved on the page without a press of hers. */
async function watchShifts(page: Page) {
  await page.addInitScript(() => {
    const seen = { shift: 0 };
    Object.assign(window, { seen });
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries() as (PerformanceEntry & {
        value: number;
        hadRecentInput: boolean;
      })[])
        if (!entry.hadRecentInput) seen.shift += entry.value;
    }).observe({ type: "layout-shift", buffered: true });
  });
  return () => page.evaluate(() => (window as unknown as { seen: { shift: number } }).seen.shift);
}

const received = (page: Page) => page.getByText("وصلتنا رسالتكِ، هنرد عليكِ قريباً");

async function fillIn(page: Page, phone: string, message: string) {
  await page.getByLabel("الاسم", { exact: true }).fill("منى عادل");
  await page.getByLabel("رقم الهاتف").fill(phone);
  await page.getByLabel("موضوع الرسالة").selectOption({ label: "شكوى" });
  await page.getByLabel("رسالتكِ").fill(message);
}

test("a guest writes in Arabic with the keyboard alone, and the shop gets her email (US1)", async ({
  browser,
}) => {
  const context = await visitor(browser);
  const page = await context.newPage();
  const shift = await watchShifts(page);
  const digits = newPhone();
  await page.goto("/ar/contact");
  await expect(page).toHaveTitle(/^تواصلي معنا/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("تواصلي معنا");

  await test.step("a press without a word leads her to what is missing", async () => {
    await page.getByRole("button", { name: "إرسال الرسالة" }).focus();
    await page.keyboard.press("Enter");
    await expect(page.getByLabel("الاسم", { exact: true })).toBeFocused();
    await expect(page.getByText("اكتبي اسمكِ.")).toBeVisible();
    await expect(page.getByText("اختاري موضوع الرسالة.")).toBeVisible();
  });

  await test.step("she fills it in field by field", async () => {
    await page.keyboard.type("منى عادل");
    await page.keyboard.press("Tab");
    // As her Arabic keyboard writes it.
    await page.keyboard.type(`٠${digits.replace(/\d/g, (d) => "٠١٢٣٤٥٦٧٨٩"[Number(d)] ?? d)}`);
    await page.keyboard.press("Tab");
    await expect(page.getByLabel("موضوع الرسالة")).toBeFocused();
    // The system draws the open list, and its keys differ between Linux and macOS.
    await page.getByLabel("موضوع الرسالة").selectOption({ label: "مشكلة في طلب" });
    await page.keyboard.press("Tab");
    await page.keyboard.type("dk 261223 4821");
    await page.keyboard.press("Tab");
    await page.keyboard.type("وصل الفستان بمقاس آخر");
    await page.keyboard.press("Enter");
    await page.keyboard.type("<b>أريد</b> تبديله");
    await expect(page.getByText("٤٠ من ٢٬٠٠٠ حرف")).toBeVisible();
    await page.keyboard.press("Tab");
    await expect(page.getByRole("button", { name: "إرسال الرسالة" })).toBeFocused();
    await page.keyboard.press("Enter");
  });

  await test.step("the confirmation takes the focus, and nothing has moved", async () => {
    await expect(received(page)).toBeVisible();
    await expect(page.locator("[data-sent]")).toBeFocused();
    await expect(received(page)).toBeInViewport();
    await expect(page.getByText(/يصلكِ الرد على واتساب أو بمكالمة/)).toBeVisible();
    expect(await shift()).toBeLessThan(0.01);
    expect(page.url()).toBe(`${storefront}/ar/contact`);
  });

  await test.step("the email holds all of it, as text", async () => {
    const email = await theEmailWith(page.request, `20${digits}`);
    expect(email.To.map(({ Address }) => Address)).toEqual([BRAND]);
    expect(email.Subject).toBe("رسالة جديدة من الموقع: مشكلة في طلب، منى عادل");
    expect(email.Text).toContain("DK-261223-4821");
    expect(email.Text).toContain("وصل الفستان بمقاس آخر");
    expect(email.HTML).not.toContain("<b>أريد");
    expect(replyLink(email)).toEqual({
      digits: `20${digits}`,
      greeting: "مرحباً، معكِ دار خديجة بخصوص رسالتكِ إلينا.",
    });
  });

  await test.step("another message starts with her name and phone", async () => {
    await page.getByRole("button", { name: "إرسال رسالة أخرى" }).press("Enter");
    await expect(page.getByLabel("موضوع الرسالة")).toBeFocused();
    await expect(page.getByLabel("الاسم", { exact: true })).toHaveValue("منى عادل");
    await expect(page.getByLabel("رسالتكِ")).toHaveValue("");
  });
  await context.close();
});

test("a customer finds her name and phone, and is answered in the language of the page", async ({
  browser,
}) => {
  const context = await visitor(browser);
  const digits = newPhone();
  await registerCustomer(context, digits, "سارة محمود");
  const page = await context.newPage();
  await page.goto("/en/contact");
  await expect(page.getByLabel("Name", { exact: true })).toHaveValue("سارة محمود");
  await expect(page.getByLabel("Phone number")).toHaveValue(`+20${digits}`);
  await page.getByLabel("Topic").selectOption({ label: "Question" });
  await page.getByLabel("Your message").fill("When is the black dress back?");
  await page.getByRole("button", { name: "Send message" }).click();
  await expect(page.getByText("We received your message")).toBeVisible();

  const email = await theEmailWith(page.request, `20${digits}`);
  expect(email.Subject).toBe("رسالة جديدة من الموقع: استفسار، سارة محمود");
  expect(replyLink(email).greeting).toBe(
    "Hello, this is Dar Khadija about the message you sent us.",
  );
  await context.close();
});

test("a message whose answer was lost keeps its text, and is one message and one email", async ({
  browser,
}) => {
  const context = await visitor(browser);
  const page = await context.newPage();
  const digits = newPhone();
  const message = "وصلني الطلب ناقصاً قطعة.";
  await page.goto("/ar/contact");
  // The server gets it, and she never hears of it.
  await page.route(
    "**/api/v1/contact?*",
    async (route) => {
      await route.fetch();
      await route.abort();
    },
    { times: 1 },
  );
  await fillIn(page, `0${digits}`, message);
  await page.getByRole("button", { name: "إرسال الرسالة" }).click();
  const refusal = page.getByRole("alert").filter({ hasText: "تعذّر إرسال رسالتكِ." });
  await expect(refusal).toContainText("أو كلّمينا على واتساب الآن.");
  await expect(refusal.getByRole("link", { name: "تحدّثي معنا على واتساب" })).toHaveAttribute(
    "href",
    /^https:\/\/wa\.me\/201012345678\?text=/,
  );
  await expect(page.getByLabel("رسالتكِ")).toHaveValue(message);

  await page.getByRole("button", { name: "إرسال الرسالة" }).click();
  await expect(received(page)).toBeVisible();
  await theEmailWith(page.request, `20${digits}`);
  // A second one would come with the next look of the job, 5 seconds later.
  await page.waitForTimeout(7000);
  expect(await emailsWith(page.request, `20${digits}`)).toHaveLength(1);
  await context.close();
});

test("she finds every way to reach the shop, and nothing empty when none is set", async ({
  browser,
}) => {
  test.slow();
  const context = await visitor(browser);
  const page = await context.newPage();
  const main = page.getByRole("main");
  const chat = main.getByRole("link", { name: "تحدّثي معنا على واتساب" });
  const greeted = (address: string | null) => new URL(address ?? "").searchParams.get("text");

  await inStore(page, "/ar/contact", async () => {
    await expect(chat).toBeVisible({ timeout: 1000 });
    await expect(main.getByText("المحل")).toBeVisible({ timeout: 1000 });
  });
  for (const link of [chat, page.getByRole("link", { name: "اطلبي على واتساب" })]) {
    const address = await link.getAttribute("href");
    expect(address).toMatch(/^https:\/\/wa\.me\/201012345678\?/);
    expect(greeted(address)).toBe("مرحباً دار خديجة، لديّ استفسار.");
  }
  await expect(main.getByRole("link", { name: "+20 2 3345 6789" })).toHaveAttribute(
    "href",
    "tel:+20233456789",
  );
  await expect(main.getByText("١٢ شارع التحرير، الدقي، الجيزة")).toBeVisible();
  await expect(main.getByRole("link", { name: "افتحي الخريطة" })).toHaveAttribute(
    "href",
    "https://maps.example.com/store",
  );
  await expect(main.getByText("يومياً من ١٠ ص إلى ١٠ م")).toBeVisible();
  await expect(main.getByRole("link", { name: "إنستجرام" })).toBeVisible();

  await page.goto("/en/contact");
  expect(
    greeted(await page.getByRole("link", { name: "Order on WhatsApp" }).getAttribute("href")),
  ).toBe("Hello Dar Khadija, I have a question.");

  await asOwner(browser, (owner) => save(owner, nothing));
  await inStore(page, "/ar/contact", async () => {
    await expect(main.getByText("اكتبي لنا هنا، وهنرد عليكِ في أسرع وقت.")).toBeVisible({
      timeout: 1000,
    });
    await expect(chat).toHaveCount(0);
  });
  // The titles of the page and of the form are all that is left.
  await expect(main.getByRole("heading")).toHaveText(["تواصلي معنا", "أرسلي لنا رسالة"]);
  await expect(main.getByRole("link")).toHaveCount(0);
  await context.close();
});
