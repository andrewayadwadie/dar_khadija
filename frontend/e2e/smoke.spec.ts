import { expect, test } from "@playwright/test";
import { dashboardUrl, pretendSignedIn } from "./support/dashboard";

const apps = { storefront: "http://localhost:3000", dashboard: dashboardUrl };

for (const [name, url] of Object.entries(apps)) {
  test(`${name} opens right-to-left in Arabic`, async ({ page, context }) => {
    await pretendSignedIn(context);
    const response = await page.goto(url);

    expect(response?.status()).toBe(200);
    await expect(page.locator("html")).toHaveAttribute("lang", "ar");
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  });
}
