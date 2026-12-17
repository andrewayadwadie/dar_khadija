import { expect, type Page } from "@playwright/test";

/** A lost call to the storefront costs at most this long. */
const IN_STORE = { timeout: 60_000 };

/** Opens the page again until the change is there. */
export async function inStore(page: Page, path: string, check: () => Promise<void>) {
  await expect(async () => {
    await page.goto(path);
    await check();
  }).toPass(IN_STORE);
}
