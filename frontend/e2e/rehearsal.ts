import { existsSync, writeFileSync } from "node:fs";
import path from "node:path";
import { expect, type Page, test } from "@playwright/test";
import { asOwner } from "./support/contact";
import { publishPage } from "./support/pages";

/** What infra/test/rehearsal.sh needs a browser for. It is run by playwright.rehearsal.config.ts, never with the tests. */
const folder = process.env.REHEARSAL_FOLDER ?? "";
const shop = process.env.HOME_STOREFRONT_URL ?? "";
const [username = "", password = ""] = (process.env.REHEARSAL_DOOR ?? "").split(":");

test.use({ httpCredentials: { username, password } });

/** Next.js writes it behind the address of every script. */
const releaseOf = (page: Page) =>
  page.evaluate(() =>
    [...document.scripts]
      .map(({ src }) => src && new URL(src).searchParams.get("dpl"))
      .find((release) => release),
  );

test("the pages of the law are published", async ({ browser }) => {
  await asOwner(browser, async (owner) => {
    await publishPage(owner, "privacy");
    await publishPage(owner, "terms");
  });
});

/** SC-004. The release begins when the file "opened" is there, and "released" is there when it has ended. */
test("a page opened before a release goes on working after it", async ({ context }) => {
  test.setTimeout(600_000);
  const failures: string[] = [];
  context.on("response", (answer) => {
    if (answer.status() >= 400) failures.push(`${answer.status()} ${answer.url()}`);
  });
  context.on("weberror", (error) => failures.push(error.error().message));

  // At these widths the filters and the search open over the page. On a wide screen both stand on it.
  const listing = await context.newPage();
  await listing.setViewportSize({ width: 390, height: 844 });
  await listing.goto(`${shop}${process.env.REHEARSAL_CATEGORY}`, { waitUntil: "networkidle" });
  const product = await context.newPage();
  await product.setViewportSize({ width: 1024, height: 800 });
  await product.goto(`${shop}${process.env.REHEARSAL_PRODUCT}`, { waitUntil: "networkidle" });
  const before = await releaseOf(listing);
  expect(before).toBeTruthy();
  for (const page of [listing, product])
    await page.evaluate(() => Object.assign(window, { sameVisit: true }));

  writeFileSync(path.join(folder, "opened"), "");
  await expect(() => expect(existsSync(path.join(folder, "released"))).toBe(true)).toPass({
    intervals: [500],
    timeout: 480_000,
  });

  // Each of the three brings scripts that the page has not needed so far, and they are those of the old release.
  await listing.bringToFront();
  await listing.getByRole("button", { name: /^تصفية/ }).click();
  await expect(listing.getByRole("dialog", { name: "تصفية القطع" })).toBeVisible();
  await listing.keyboard.press("Escape");

  await product.bringToFront();
  await product.getByRole("banner").getByRole("link", { name: "بحث" }).click();
  await expect(product.getByRole("dialog", { name: "البحث في المتجر" })).toBeVisible();
  await product.keyboard.press("Escape");
  await product.getByRole("group", { name: "اللون" }).getByRole("radio").first().check();
  await product.getByRole("radio", { name: "L", exact: true }).check();
  await product
    .getByRole("main")
    .getByRole("button", { name: "أضيفي إلى الحقيبة" })
    .first()
    .click();
  await expect(product.getByText("أُضيفت إلى الحقيبة")).toBeVisible();
  await product
    .getByRole("banner")
    .getByRole("link", { name: /^الحقيبة/ })
    .click();
  await expect(product.getByRole("dialog", { name: "حقيبتكِ" })).toBeVisible();

  // Neither page was loaded afresh for that.
  for (const page of [listing, product])
    expect(await page.evaluate(() => "sameVisit" in window)).toBe(true);

  // She moves on to a page that was not loaded beforehand, and it comes whole from the new release.
  await listing.getByRole("main").getByRole("article").last().getByRole("link").last().click();
  await listing.waitForURL("**/ar/p/**");
  await expect(async () => expect(await releaseOf(listing)).not.toBe(before)).toPass({
    timeout: 15_000,
  });
  expect(await listing.evaluate(() => "sameVisit" in window)).toBe(false);
  expect(failures).toEqual([]);
});
