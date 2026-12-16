import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";
import { expectAccessible } from "./support/admins";
import { dashboardUrl, fillSignIn, ownerAccount, signIn } from "./support/dashboard";

// These use the real API, so they run one at a time: see "dashboard-api" in playwright.config.ts.
test.use({ baseURL: dashboardUrl });

const accountMenu = (page: Page) => page.getByRole("banner").getByRole("button", { name: /^حساب/ });
const title = (page: Page) => page.getByRole("heading", { level: 1 });

async function chooseFromAccountMenu(page: Page, name: string) {
  await accountMenu(page).click();
  await page.getByRole("banner").getByRole("button", { name, exact: true }).click();
}

test("a visitor signs in in Arabic and reaches the page she asked for", async ({ page }) => {
  await page.goto("/ar/profile");
  await expect(page).toHaveURL("/ar/login?next=%2Far%2Fprofile");
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(title(page)).toHaveText("تسجيل الدخول");

  // An unknown address, so that no try counts against the Owner.
  await fillSignIn(page, { email: "nobody@example.com", password: "not-her-password" });
  await expect(page.getByText("البريد الإلكتروني أو كلمة المرور غير صحيحة.")).toBeVisible();
  const password = page.getByLabel("كلمة المرور", { exact: true });
  await expect(password).toBeFocused();
  await expect(password).toHaveValue("");

  await fillSignIn(page);
  await expect(page).toHaveURL("/ar/profile");
  await expect(accountMenu(page)).toBeVisible();
});

test("a visitor signs in in English and stays in English", async ({ page }) => {
  await page.goto("/en/orders");
  await expect(page).toHaveURL("/en/login?next=%2Fen%2Forders");
  await expect(title(page)).toHaveText("Sign in");
  await page.goto("/en/login");
  await fillSignIn(page);
  await expect(page).toHaveURL("/en");
});

test("the session is renewed without asking her again", async ({ page }) => {
  await signIn(page);
  const stored = await page.evaluate(() => JSON.stringify([localStorage, sessionStorage]));
  expect(stored, "no token in the browser's storage").not.toContain("eyJ");

  // The token is only in memory, so a reload needs a new one.
  const renewal = page.waitForResponse("**/api/v1/admin/auth/refresh");
  await page.reload();
  expect((await renewal).status()).toBe(200);
  await expect(accountMenu(page)).toBeVisible();

  // A token that runs out while she works: the call is refused once, then sent again.
  let calls = 0;
  await page.route("**/api/v1/admin/auth/logout-all", (route) =>
    ++calls === 1 ? route.fulfill({ status: 401 }) : route.continue(),
  );
  const second = page.waitForResponse("**/api/v1/admin/auth/refresh");
  await chooseFromAccountMenu(page, "تسجيل الخروج من كل الأجهزة");
  expect((await second).status()).toBe(200);
  await expect(page).toHaveURL(/\/ar\/login$/);
  expect(calls).toBe(2);
});

test("signing out ends the session on the server too", async ({ page, context }) => {
  await signIn(page);
  await expect(accountMenu(page)).toBeVisible();
  const cookies = await context.cookies();
  expect(cookies.find(({ name }) => name === "dk_admin_refresh")?.httpOnly).toBe(true);

  await chooseFromAccountMenu(page, "تسجيل الخروج");
  await expect(page).toHaveURL(/\/ar\/login$/);
  await page.goto("/ar");
  await expect(page).toHaveURL("/ar/login");

  // A copy of her cookies is worth nothing now.
  await context.addCookies(cookies);
  await page.goto("/ar");
  await expect(page).toHaveURL("/ar/login");
});

test("signing out everywhere ends the session on her other device", async ({ page, browser }) => {
  const otherDevice = await browser.newContext({ baseURL: dashboardUrl });
  const otherPage = await otherDevice.newPage();
  await signIn(otherPage);
  await signIn(page);

  await chooseFromAccountMenu(page, "تسجيل الخروج من كل الأجهزة");
  await expect(page).toHaveURL(/\/ar\/login$/);
  await otherPage.reload();
  await expect(otherPage).toHaveURL(/\/ar\/login$/);
  await otherDevice.close();
});

test("a locked account shows the time left and allows a new try when it ends", async ({ page }) => {
  // The narrowest screen, where the countdown is most likely to wrap.
  await page.setViewportSize({ width: 320, height: 900 });
  await page.clock.install();
  await page.goto("/ar/login");

  // An unknown address is locked in the same way, and no other test waits for it.
  const account = { email: `locked-${Date.now()}@example.com`, password: "not-her-password" };
  for (let tries = 0; tries < 6; tries++) {
    const answer = page.waitForResponse("**/api/v1/admin/auth/login");
    await fillSignIn(page, account);
    if ((await (await answer).json()).code === "AUTH_LOCKED") break;
    await expect(page.getByLabel("كلمة المرور", { exact: true })).toHaveValue("");
  }

  await expect(title(page)).toHaveText("تم إيقاف الدخول مؤقتاً");
  await expect(title(page)).toBeFocused();
  const button = page.getByRole("button", { name: "دخول", exact: true });
  const status = page.getByRole("status").filter({ hasText: /\S/ });
  const timeLeft = page.getByText(/يمكن المحاولة مرة أخرى بعد [٠-٩]{2}:[٠-٩]{2} دقيقة/);
  await expect(timeLeft).toBeVisible();
  await expect(button).toBeDisabled();
  await expect(status).toHaveText("تم إيقاف الدخول مؤقتاً. يمكن المحاولة مرة أخرى بعد ١٥ دقيقة.");

  const first = await timeLeft.textContent();
  await page.clock.runFor(2000);
  await expect(timeLeft).not.toHaveText(first ?? "");
  await expectAccessible(page);

  const before = await button.boundingBox();
  await page.clock.fastForward("15:00");
  await expect(status).toHaveText("يمكنك المحاولة الآن");
  await expect(button).toBeEnabled();
  expect(await button.boundingBox(), "nothing moves when it ends").toEqual(before);
});

test("the address never holds what she typed", async ({ page }) => {
  await page.goto("/ar/login");
  await fillSignIn(page, { ...ownerAccount(), password: "" });
  await expect(page.getByLabel("كلمة المرور", { exact: true })).toBeFocused();
  await expect(page).toHaveURL("/ar/login");
});

for (const path of ["/ar/login", "/en/login"]) {
  for (const colorScheme of ["light", "dark"] as const) {
    test(`${path} is accessible and fits every width in ${colorScheme}`, async ({ page }) => {
      await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
      await page.goto(path);
      for (const width of [320, 390, 768, 1024, 1440]) {
        await page.setViewportSize({ width, height: 900 });
        const extra = await page.evaluate(
          () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
        );
        expect(extra, `at ${width}px`).toBe(0);
      }
      expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    });
  }
}
