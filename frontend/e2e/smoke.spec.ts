import { expect, test } from "@playwright/test";

const apps = { storefront: "http://localhost:3000", dashboard: "http://localhost:3001" };

for (const [name, url] of Object.entries(apps)) {
  test(`${name} opens right-to-left in Arabic`, async ({ page, context }) => {
    await context.addCookies([{ name: "dk_admin_session", value: "1", url: apps.dashboard }]);
    const response = await page.goto(url);

    expect(response?.status()).toBe(200);
    await expect(page.locator("html")).toHaveAttribute("lang", "ar");
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  });
}
