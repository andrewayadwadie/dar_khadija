import { readFile } from "node:fs/promises";
import { expect, type Page, test } from "@playwright/test";
import {
  type Account,
  addAdmin,
  adminsPage,
  expectAccessible,
  expectToFitEveryWidth,
  finishedSignIn,
  row,
  sidebar,
  toast,
} from "./support/admins";
import { Authenticator } from "./support/authenticator";
import { dashboardUrl, fillSignIn, signIn } from "./support/dashboard";

// These use the real API, so they run one at a time: see "dashboard-api" in playwright.config.ts.
test.use({ baseURL: dashboardUrl });

// An authenticator code works once, so some steps wait for the next one.
test.describe.configure({ timeout: 180_000 });

const setupPage = "/ar/profile/two-factor";
const title = (page: Page) => page.getByRole("heading", { level: 1 });
const codeField = (page: Page) => page.getByLabel(/^(رمز التحقق|Verification code)$/);
const recoveryField = (page: Page) => page.getByLabel("رمز الاسترداد", { exact: true });
const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const requireForAll = (page: Page) =>
  page.getByRole("switch", { name: "اشتراط التحقق بخطوتين لكل المسؤولين" });

/** A key pressed before the rule is loaded does nothing, and `press` does not wait for that. */
async function switchRule(page: Page) {
  await expect(requireForAll(page)).toBeEnabled();
  await requireForAll(page).press("Space");
}

const linkApp = async (page: Page) => new Authenticator(await page.locator("code").innerText());

async function confirmSetup(page: Page, code: string) {
  await codeField(page).fill(code);
  await button(page, "تفعيل التحقق بخطوتين").click();
}

async function readCodes(page: Page) {
  await expect(title(page)).toHaveText("رموز الاسترداد");
  // The button she pressed is gone. Her place is now the title, which is above it on a phone.
  await expect(title(page)).toBeFocused();
  await expect(title(page)).toBeInViewport();
  const codes = page.getByRole("main").getByText(/^[A-Z0-9]+(-[A-Z0-9]+)+$/);
  await expect(codes).toHaveCount(10);
  return codes.allInnerTexts();
}

async function finishSetup(page: Page) {
  await expect(button(page, "إنهاء والذهاب إلى لوحة التحكم")).toBeDisabled();
  await page.getByRole("checkbox", { name: "حفظتُ الرموز في مكان آمن" }).check();
  await button(page, "إنهاء والذهاب إلى لوحة التحكم").click();
  await expect(page).toHaveURL("/ar");
}

async function turnOn(page: Page) {
  await page.goto(setupPage);
  const app = await linkApp(page);
  await confirmSetup(page, await app.nextCode());
  await finishSetup(page);
  return app;
}

/** Leaves her session behind and signs in again, up to the second step. */
async function openCodeStep(page: Page, account: Account, asked = "/ar") {
  await page.context().clearCookies();
  await page.goto(asked);
  await fillSignIn(page, account);
  await expect(page).toHaveURL("/ar/two-factor");
}

async function useRecoveryCode(page: Page, code: string) {
  await recoveryField(page).fill(code);
  await button(page, "دخول").click();
}

test("an admin turns it on, then signs in with a code and with a recovery code", async ({
  page,
  browser,
}) => {
  await signIn(page);
  await page.goto(adminsPage);
  const salma = await addAdmin(page, "مدير");
  const hers = await finishedSignIn(browser, salma);

  await hers.goto("/ar/profile");
  await hers.getByRole("link", { name: "تفعيل", exact: true }).click();
  await expect(hers).toHaveURL(setupPage);
  await expect(hers.getByRole("img", { name: "رمز QR لربط تطبيق المصادقة" })).toBeVisible();
  const app = await linkApp(hers);

  await confirmSetup(hers, "12");
  await expect(hers.getByText("اكتبي الأرقام الستة كلها.")).toBeVisible();
  await confirmSetup(hers, app.wrongCode());
  await expect(hers.getByText("الرمز غير صحيح أو استُخدم من قبل.")).toBeVisible();
  await expect(codeField(hers)).toHaveValue("");
  await confirmSetup(hers, await app.nextCode());

  const codes = await readCodes(hers);
  const [used = "", alsoUsed = "", unused = ""] = codes;
  const download = hers.waitForEvent("download");
  await button(hers, "تنزيل كملف نصي").click();
  expect(await readFile(await (await download).path(), "utf8")).toBe(codes.join("\n"));
  await finishSetup(hers);

  await hers.goto("/ar/profile");
  await expect(hers.getByText("متبقٍ ١٠ من ١٠ رموز استرداد")).toBeVisible();
  const today = new Intl.DateTimeFormat("ar-EG", {
    day: "numeric",
    month: "long",
    timeZone: "Africa/Cairo",
  }).format(new Date());
  await expect(hers.getByText(`مفعّل منذ ${today}`)).toBeVisible();

  // With the app. The page she asked for opens after the second step.
  await openCodeStep(hers, salma, "/ar/profile");
  await expect(hers.getByText(salma.email)).toBeVisible();
  await codeField(hers).fill(await app.nextCode());
  await button(hers, "تأكيد").click();
  await expect(hers).toHaveURL("/ar/profile");

  // Without her phone.
  await openCodeStep(hers, salma);
  await button(hers, "استخدام رمز استرداد بدلاً من ذلك").click();
  await useRecoveryCode(hers, "");
  await expect(hers.getByText("اكتبي رمز الاسترداد.")).toBeVisible();
  await useRecoveryCode(hers, used.toLowerCase());
  await expect(hers).toHaveURL("/ar");
  await hers.goto("/ar/profile");
  await expect(hers.getByText("متبقٍ ٩ من ١٠ رموز استرداد")).toBeVisible();

  await openCodeStep(hers, salma, "/ar/profile");
  await button(hers, "استخدام رمز استرداد بدلاً من ذلك").click();
  await useRecoveryCode(hers, used);
  await expect(hers.getByText("الرمز غير صحيح أو استُخدم من قبل.")).toBeVisible();
  await useRecoveryCode(hers, alsoUsed);
  await expect(hers).toHaveURL("/ar/profile");
  await expect(hers.getByText("متبقٍ ٨ من ١٠ رموز استرداد")).toBeVisible();

  // New codes, then off again.
  await button(hers, "رموز جديدة").click();
  const newCodes = hers.getByRole("dialog", { name: "إنشاء رموز استرداد جديدة" });
  await codeField(hers).fill(await app.nextCode());
  await newCodes.getByRole("button", { name: "إنشاء الرموز" }).click();
  await expect(newCodes.getByRole("listitem")).toHaveCount(10);
  await expect(newCodes.getByText(unused)).toHaveCount(0);
  await newCodes.getByRole("button", { name: "تم", exact: true }).click();
  await expect(hers.getByText("متبقٍ ١٠ من ١٠ رموز استرداد")).toBeVisible();

  await button(hers, "إيقاف").click();
  const off = hers.getByRole("dialog", { name: "إيقاف التحقق بخطوتين؟" });
  await codeField(hers).fill(await app.nextCode());
  await off.getByRole("button", { name: "إيقاف", exact: true }).click();
  await expect(toast(hers, "تم إيقاف التحقق بخطوتين.")).toBeVisible();
  await expect(hers.getByText("حماية إضافية برمز من هاتفك.")).toBeVisible();
  await hers.context().close();
});

test("wrong codes lock the account and show the time left", async ({ page, browser }) => {
  await signIn(page);
  await page.goto(adminsPage);
  const salma = await addAdmin(page, "مدير");
  const hers = await finishedSignIn(browser, salma);
  const app = await turnOn(hers);
  await openCodeStep(hers, salma);

  for (let tries = 0; tries < 6; tries++) {
    const answer = hers.waitForResponse("**/api/v1/admin/auth/2fa");
    await codeField(hers).fill(app.wrongCode());
    await button(hers, "تأكيد").click();
    if ((await (await answer).json()).code === "AUTH_LOCKED") break;
    await expect(codeField(hers)).toHaveValue("");
  }

  await expect(title(hers)).toHaveText("تم إيقاف الدخول مؤقتاً");
  await expect(title(hers)).toBeFocused();
  const timeLeft = hers.getByText(/يمكن المحاولة مرة أخرى بعد [٠-٩]{2}:[٠-٩]{2} دقيقة/);
  const first = await timeLeft.textContent();
  await expect(timeLeft).not.toHaveText(first ?? "");
  // This step ends long before the lockout does, so there is nothing to type here any more.
  await expect(codeField(hers)).toHaveCount(0);
  await expectAccessible(hers);
  await expectToFitEveryWidth(hers);

  await hers.getByRole("link", { name: "الرجوع لتسجيل الدخول" }).click();
  await expect(hers).toHaveURL("/ar/login");
  await hers.context().close();
});

test("an Owner turns it off for an admin who lost her phone", async ({ page, browser }) => {
  await signIn(page);
  await page.goto(adminsPage);
  const salma = await addAdmin(page, "مدير");
  const hers = await finishedSignIn(browser, salma);
  await turnOn(hers);

  await page.reload();
  await page.getByRole("button", { name: `إجراءات أخرى لحساب ${salma.name}` }).click();
  await button(page, "إيقاف التحقق بخطوتين").click();
  const dialog = page.getByRole("dialog", { name: `إيقاف التحقق بخطوتين لحساب ${salma.name}؟` });
  const submit = dialog.getByRole("button", { name: "إيقاف التحقق بخطوتين" });
  await expect(submit).toBeDisabled();
  await dialog.getByRole("checkbox").check();
  await submit.click();
  await expect(toast(page, `تم إيقاف التحقق بخطوتين لحساب ${salma.name}.`)).toBeVisible();
  await expect(row(page, salma)).toContainText("غير مفعّل");

  await hers.reload();
  await expect(hers).toHaveURL(/\/ar\/login/);
  await fillSignIn(hers, salma);
  await expect(hers).toHaveURL("/ar");
  await hers.context().close();
});

test("the rule for all asks for the setup at the next sign-in", async ({ page, browser }) => {
  await signIn(page);
  await page.goto(adminsPage);
  // Another Owner sets the rule, so that the first one can always sign in with her password.
  const nora = await addAdmin(page, "المالك");
  try {
    const salma = await addAdmin(page, "موظف طلبات");
    const noras = await finishedSignIn(browser, nora);
    const hers = await finishedSignIn(browser, salma);

    await noras.goto(adminsPage);
    await switchRule(noras);
    await expect(
      noras.getByText("فعّلي التحقق بخطوتين على حسابك أولاً من الملف الشخصي."),
    ).toBeVisible();
    await expect(requireForAll(noras)).not.toBeChecked();
    await expect(requireForAll(noras)).toBeFocused();
    const norasApp = await turnOn(noras);
    await noras.goto(adminsPage);
    await switchRule(noras);
    await expect(toast(noras, "أصبح التحقق بخطوتين مطلوباً من كل المسؤولين.")).toBeVisible();
    await expect(requireForAll(noras)).toBeChecked();

    // Her open session continues, and the next sign-in asks.
    await hers.reload();
    // The menu comes after the session is renewed. A renewal still on its way would bring the
    // cookie back after it is cleared.
    await expect(sidebar(hers).getByRole("link").first()).toBeVisible();
    await expect(hers).toHaveURL("/ar");
    await hers.context().clearCookies();
    await hers.goto("/ar");
    await fillSignIn(hers, salma);
    await expect(hers).toHaveURL("/ar/two-factor-setup");
    await expect(hers.getByText("التحقق بخطوتين إلزامي في هذا المتجر")).toBeVisible();
    await expect(button(hers, "لاحقاً")).toHaveCount(0);
    const app = await linkApp(hers);
    await expectAccessible(hers);
    await confirmSetup(hers, await app.nextCode());
    await readCodes(hers);
    await finishSetup(hers);

    // Nobody turns off her own while the rule holds.
    await noras.goto("/ar/profile");
    await button(noras, "إيقاف").click();
    await codeField(noras).fill(await norasApp.nextCode());
    await noras.getByRole("dialog").getByRole("button", { name: "إيقاف", exact: true }).click();
    await expect(
      noras.getByText("مالك المتجر جعل التحقق بخطوتين مطلوباً، لذا لا يمكن إيقافه."),
    ).toBeVisible();
    await noras.context().close();
    await hers.context().close();
  } finally {
    // The other tests need the rule off and only one Owner.
    await page.goto(adminsPage);
    await expect(requireForAll(page)).toBeEnabled();
    if (await requireForAll(page).isChecked()) {
      await switchRule(page);
      await expect(toast(page, "لم يعد التحقق بخطوتين مطلوباً من الجميع.")).toBeVisible();
    }
    await page.getByRole("button", { name: `تعديل ${nora.name}` }).click();
    const form = page.getByRole("dialog", { name: "تعديل المسؤول" });
    await form.getByLabel("الدور").selectOption({ label: "مدير" });
    await form.getByRole("button", { name: "حفظ التغييرات" }).click();
    await expect(form).toBeHidden();
  }
});

for (const colorScheme of ["light", "dark"] as const) {
  test(`the screens are accessible and fit every width in ${colorScheme}`, async ({
    page,
    browser,
  }) => {
    await signIn(page);
    await page.goto(adminsPage);
    const salma = await addAdmin(page, "مدير");
    const hers = await finishedSignIn(browser, salma);
    for (const each of [page, hers]) {
      await each.emulateMedia({ colorScheme, reducedMotion: "reduce" });
    }
    const check = async (shown: Page, name: string) => {
      await expectAccessible(shown);
      await test.info().attach(name, {
        body: await shown.screenshot({ fullPage: true }),
        contentType: "image/png",
      });
      await expectToFitEveryWidth(shown);
    };

    for (const locale of ["en", "ar"]) {
      await hers.goto(`/${locale}/profile/two-factor`);
      await expect(hers.locator("code")).toBeVisible();
      await check(hers, `setup-${locale}`);
    }
    const app = await linkApp(hers);
    await confirmSetup(hers, await app.nextCode());
    await readCodes(hers);
    await check(hers, "codes-ar");
    await finishSetup(hers);

    for (const [locale, newCodes] of [
      ["en", "New codes"],
      ["ar", "رموز جديدة"],
    ] as const) {
      await hers.goto(`/${locale}/profile`);
      await expect(button(hers, newCodes)).toBeVisible();
      await check(hers, `profile-${locale}`);
      await button(hers, newCodes).click();
      await expect(hers.getByRole("dialog")).toBeVisible();
      await check(hers, `new-codes-${locale}`);
    }

    for (const [locale, more, turnOff] of [
      ["en", "More actions for", "Turn off two-step verification"],
      ["ar", "إجراءات أخرى لحساب", "إيقاف التحقق بخطوتين"],
    ] as const) {
      await page.goto(`/${locale}/settings/admins`);
      await page.getByRole("button", { name: `${more} ${salma.name}` }).click();
      await button(page, turnOff).click();
      await expect(page.getByRole("dialog")).toBeVisible();
      await check(page, `turn-off-${locale}`);
    }

    for (const [locale, withRecoveryCode] of [
      ["en", "Use a recovery code instead"],
      ["ar", "استخدام رمز استرداد بدلاً من ذلك"],
    ] as const) {
      await hers.context().clearCookies();
      await hers.goto(`/${locale}/login`);
      await fillSignIn(hers, salma);
      await expect(codeField(hers)).toBeVisible();
      await check(hers, `code-${locale}`);
      await button(hers, withRecoveryCode).click();
      await expect(codeField(hers)).toHaveCount(0);
      await check(hers, `recovery-${locale}`);
    }
    await hers.context().close();
  });
}
