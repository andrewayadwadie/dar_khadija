import AxeBuilder from "@axe-core/playwright";
import { type Browser, devices, expect, type Page, test } from "@playwright/test";
import type { components } from "../packages/api-client/src/schema";
import { api, makeCategory, makeProduct, read } from "./support/catalog";
import { asOwner } from "./support/contact";
import { CODE, newPhone, registerCustomer, storefront } from "./support/customer";
import { checkTrap } from "./support/keyboard";
import { watchShifts } from "./support/layout-shift";
import { emailsWith, theEmailWith } from "./support/mailbox";
import { inStore } from "./support/storefront";

type ProductView = components["schemas"]["ProductView"];
type Lookup = {
  id: number;
  nameAr: string;
  nameEn: string;
  code: null | string;
  isActive: boolean;
};

test.describe.configure({ mode: "serial" });

const run = Date.now().toString(36);
const dress = { ar: "فستان ينفد سريعاً", en: `Quickly gone dress ${run}` };
/** One dress in two colours. In the first, S and M are sold out and L is there; the second has nothing left. */
const shop = { category: 0, id: 0, slug: "", colors: [] as Lookup[], variants: {} as VariantIds };
type VariantIds = Record<"S" | "M" | "L", number>;

test.beforeAll(({ browser }) =>
  asOwner(browser, async (page) => {
    shop.category = await makeCategory(page, "فساتين تنفد", `Gone dresses ${run}`, false);
    shop.colors = (await read<Lookup[]>(page, "/lookups/colors"))
      .filter((color) => color.isActive)
      .slice(0, 2);
    const all = (await read<(Lookup & { group: string })[]>(page, "/lookups/sizes")).filter(
      (size) => size.isActive && size.group === "Clothing",
    );
    const sizes = (["S", "M", "L"] as const).map((code) => {
      const size = all.find((each) => each.code === code);
      if (!size) throw new Error(`No size ${code}`);
      return size;
    });
    shop.id = await makeProduct(page, shop.category, dress, { stock: 0, picture: true });
    const { rowVersion, slug } = await read<ProductView>(page, `/products/${shop.id}`);
    shop.slug = slug;
    const saved = await api(page, "PUT", `/products/${shop.id}/variants`, {
      rowVersion,
      colorIds: shop.colors.map(({ id }) => id),
      sizeIds: sizes.map(({ id }) => id),
      rows: shop.colors.flatMap((color, second) =>
        sizes.map((size) => ({
          colorId: color.id,
          sizeId: size.id,
          sku: null,
          stockQuantity: !second && size.code === "L" ? 5 : 0,
          isActive: true,
        })),
      ),
    });
    expect(saved.ok(), await saved.text()).toBe(true);
    const { variants } = await read<ProductView>(page, `/products/${shop.id}`);
    for (const size of sizes) {
      const variant = variants.find(
        (each) => each.colorId === shop.colors[0]?.id && each.sizeId === size.id,
      );
      if (!variant) throw new Error(`No variant in ${size.code}`);
      shop.variants[size.code as keyof VariantIds] = variant.id;
    }
    const published = await api(page, "POST", `/products/${shop.id}/publish`);
    expect(published.ok(), await published.text()).toBe(true);
    await inStore(page, `${storefront}/ar/p/${slug}`, async () => {
      await expect(page.getByRole("heading", { level: 1, name: dress.ar })).toBeVisible({
        timeout: 2000,
      });
    });
  }),
);

test.afterAll(({ browser }) =>
  asOwner(browser, async (page) => {
    if (shop.id) expect((await api(page, "DELETE", `/products/${shop.id}`)).ok()).toBe(true);
    if (shop.category) await api(page, "DELETE", `/categories/${shop.category}`);
  }),
);

const restock = (browser: Browser, size: keyof VariantIds, change: number) =>
  asOwner(browser, async (page) => {
    const adjusted = await api(page, "POST", `/variants/${shop.variants[size]}/stock-adjust`, {
      change,
      reason: "Restock",
      note: null,
    });
    expect(adjusted.ok(), await adjusted.text()).toBe(true);
  });

const address = (locale: "ar" | "en", size = "") =>
  `${storefront}/${locale}/p/${shop.slug}?color=${shop.colors[0]?.id}${size && `&size=${size}`}`;

const words = {
  ar: {
    notify: "أبلغيني عند التوفر",
    waiting: "سنخبركِ على واتساب حين يتوفر",
    cancel: "إلغاء التنبيه",
    add: "أضيفي إلى الحقيبة",
    buy: "اشتري الآن",
    soldOut: "نفدت الكمية",
  },
  en: {
    notify: "Notify me",
    waiting: "We’ll tell you on WhatsApp when it’s back",
    cancel: "Cancel the alert",
    add: "Add to bag",
    buy: "Buy now",
    soldOut: "sold out",
  },
};

async function checkAxe(page: Page, scope = "main") {
  // Colours are measured once what is on screen has finished appearing.
  await page.waitForFunction(() =>
    document
      .getAnimations()
      .every(
        (each) => each.playState !== "running" || each.effect?.getTiming().iterations === Infinity,
      ),
  );
  expect((await new AxeBuilder({ page }).include(scope).analyze()).violations).toEqual([]);
}

/** For half a second after a press the browser forgives every shift, and a real answer can take longer. */
const slowly = (page: Page) =>
  page.route("**/api/v1/back-in-stock**", async (route) => {
    await page.waitForTimeout(700);
    await route.continue();
  });

test("a guest on her phone is told when her size is back (US2)", async ({ browser }) => {
  // The shop looks for what is back once a minute, and then the message is sent.
  test.setTimeout(180_000);
  const context = await browser.newContext({
    ...devices["Pixel 7"],
    viewport: { width: 390, height: 844 },
    colorScheme: "light",
  });
  const page = await context.newPage();
  const shift = await watchShifts(page);
  await slowly(page);
  const main = page.getByRole("main");
  const { notify, waiting, cancel, add, buy, soldOut } = words.ar;
  const button = main.getByRole("button", { name: notify });
  const line = main.getByText(waiting).first();
  const phone = newPhone();
  const drawer = page.getByRole("dialog");

  await test.step("a sold-out size can be chosen, and one primary button offers to tell her", async () => {
    await page.goto(address("ar"));
    await expect(main.getByRole("button", { name: add })).toBeVisible();
    await main.getByRole("radio", { name: `M, ${soldOut}` }).check();
    await expect(page).toHaveURL(/size=M/);
    await expect(button).toBeVisible();
    await expect(main.getByRole("button", { name: add })).toBeHidden();
    await expect(main.getByRole("button", { name: buy })).toBeHidden();
    await expect(main.getByText("رسالة واحدة على واتساب، بدون حساب.")).toBeVisible();
    await checkAxe(page);
  });

  await test.step("she confirms her number with a code", async () => {
    await button.click();
    await expect(drawer).toContainText(`${dress.ar}، ${shop.colors[0]?.nameAr}، M`);
    await checkAxe(page, "dialog[open]");
    await drawer.getByLabel("رقم الموبايل").fill(`0${phone}`);
    await drawer.getByRole("button", { name: "أرسلي الرمز" }).click();
    const code = drawer.getByRole("textbox", { name: "رمز التحقق" });
    await expect(code).toBeFocused();
    await checkAxe(page, "dialog[open]");

    await code.fill("000000");
    await expect(drawer.getByRole("alert")).toContainText("الرمز غير صحيح");
    await code.fill(CODE);
    await expect(drawer).toBeHidden();
    await expect(line).toBeFocused();
    await expect(line).toBeInViewport();
    await expect(main.getByText("رسالة واحدة على واتساب، إلى الرقم الذي أكدتِه.")).toBeVisible();
    await checkAxe(page);
  });

  await test.step("she still waits after a reload, and nothing has moved", async () => {
    expect(await shift()).toBeLessThan(0.01);
    await page.reload();
    await expect(line).toBeVisible();
    await expect(button).toBeHidden();
    expect(await shift()).toBeLessThan(0.01);
  });

  await test.step("the next size takes one tap, and can be taken back", async () => {
    await main.getByRole("radio", { name: `S, ${soldOut}` }).check();
    await button.click();
    await expect(line).toBeVisible();
    await expect(drawer).toBeHidden();
    await main.getByRole("button", { name: cancel }).click();
    await expect(button).toBeVisible();
    await expect(page.getByRole("status").filter({ hasText: "أُلغي التنبيه" })).toHaveCount(1);
    await main.getByRole("radio", { name: `M, ${soldOut}` }).check();
    await expect(line).toBeVisible();
  });

  await test.step("both sizes come back: one message, for the size she waits for", async () => {
    await page.unrouteAll({ behavior: "wait" });
    await restock(browser, "S", 3);
    await restock(browser, "M", 3);
    let link = "";
    await expect(async () => {
      const email = await theEmailWith(page.request, `20${phone}`);
      expect(email.Text).toContain(dress.ar);
      link =
        /https?:\/\/[^"\s]+\/ar\/p\/[^"\s<]+/.exec(email.HTML)?.[0].replaceAll("&amp;", "&") ?? "";
      expect(link).not.toBe("");
    }).toPass({ timeout: 100_000 });
    const { pathname, search } = new URL(link);
    expect(pathname).toBe(`/ar/p/${shop.slug}`);

    await page.goto(`${storefront}${pathname}${search}`);
    await expect(main.getByRole("radio", { name: shop.colors[0]?.nameAr })).toBeChecked();
    await expect(main.getByRole("radio", { name: "M", exact: true })).toBeChecked();
    await expect(main.getByRole("button", { name: add })).toBeVisible();
    await expect(line).toBeHidden();
    expect(await emailsWith(page.request, `20${phone}`)).toHaveLength(1);
  });
  await context.close();
});

test("a customer does it from the keyboard, in English and dark (US2)", async ({ browser }) => {
  const context = await browser.newContext({
    baseURL: storefront,
    viewport: { width: 1280, height: 900 },
    colorScheme: "dark",
  });
  const page = await context.newPage();
  const main = page.getByRole("main");
  const { notify, waiting, cancel, soldOut } = words.en;
  const button = main.getByRole("button", { name: notify });
  const second = shop.colors[1]?.nameEn;

  await test.step("a guest can leave the dialog, and is back at the button", async () => {
    await page.goto(address("en"));
    await main.getByRole("radio", { name: `${second}, ${soldOut}` }).focus();
    await page.keyboard.press("Space");
    // Everything is sold out in this colour, so the button asks for the size.
    await button.focus();
    await page.keyboard.press("Enter");
    await expect(main.getByRole("alert")).toHaveText("Choose a size");
    await expect(main.getByRole("radio", { name: `S, ${soldOut}` })).toBeFocused();
    await page.keyboard.press("Space");
    await button.focus();
    await page.keyboard.press("Enter");
    const dialog = page.getByRole("dialog", { name: notify });
    await expect(dialog.getByLabel("Mobile number")).toBeFocused();
    await checkTrap(page, dialog, 4);
    await checkAxe(page, "dialog[open]");
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(button).toBeFocused();
  });

  await test.step("signed in she presses once, and once more to take it back", async () => {
    await registerCustomer(context, newPhone(), "منى عادل");
    await page.reload();
    await expect(
      main.getByText("One message on WhatsApp, to the number of your account."),
    ).toBeVisible();
    await button.focus();
    await page.keyboard.press("Enter");
    await expect(main.getByText(waiting).first()).toBeFocused();
    await checkAxe(page);
    await page.keyboard.press("Tab");
    await expect(main.getByRole("button", { name: cancel })).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(button).toBeFocused();
  });
  await context.close();
});
