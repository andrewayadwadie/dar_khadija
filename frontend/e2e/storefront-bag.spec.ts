import { devices, expect, type Page, test } from "@playwright/test";
import type { components } from "../packages/api-client/src/schema";
import { api, makeCategory, makeProduct, read } from "./support/catalog";
import { makeCoupon } from "./support/coupons";
import { dashboardUrl, signIn } from "./support/dashboard";
import { inStore } from "./support/storefront";

type AdminSettings = components["schemas"]["AdminSettings"];
type CategoryView = components["schemas"]["CategoryView"];
type ProductView = components["schemas"]["ProductView"];

const storefront = process.env.HOME_STOREFRONT_URL ?? "http://localhost:3000";

test.use({ baseURL: dashboardUrl });
// One set of products for the whole file.
test.describe.configure({ mode: "default" });

const names = { dress: "فستان الحقيبة", scarf: "وشاح الحقيبة", accessory: "إكسسوار الحقيبة" };
let shelf: { path: string; categoryId: number };
const products: { id: number; variantId: number }[] = [];

test.beforeAll(async ({ browser }) => {
  const page = await browser.newPage({ baseURL: dashboardUrl });
  await signIn(page);
  const run = Date.now().toString(36);
  const categoryId = await makeCategory(page, "رف الحقيبة", `Bag shelf ${run}`, false);
  const { slug } = await read<CategoryView>(page, `/categories/${categoryId}`);
  shelf = { path: `${storefront}/ar/c/${slug}`, categoryId };
  for (const [name, price] of [
    [names.dress, 1200],
    [names.scarf, 300],
    [names.accessory, 100],
  ] as const) {
    const id = await makeProduct(
      page,
      categoryId,
      { ar: name, en: `Bag piece ${price} ${run}` },
      { stock: 20, picture: true, publish: true, price },
    );
    const [variant] = (await read<ProductView>(page, `/products/${id}`)).variants;
    if (!variant) throw new Error("The product has no variant");
    products.push({ id, variantId: variant.id });
  }
  await inStore(page, shelf.path, async () => {
    await expect(card(page, names.scarf)).toBeVisible({ timeout: 2000 });
  });
  await page.close();
});

test.afterAll(async ({ browser }) => {
  const page = await browser.newPage({ baseURL: dashboardUrl });
  await signIn(page);
  for (const { id } of products.splice(0))
    expect((await api(page, "DELETE", `/products/${id}`)).ok()).toBe(true);
  expect((await api(page, "DELETE", `/categories/${shelf.categoryId}`)).ok()).toBe(true);
  await page.close();
});

const card = (page: Page, name: string) =>
  page.getByRole("article").filter({ has: page.getByRole("link", { name, exact: true }) });
const bagIcon = (page: Page) => page.getByRole("banner").getByRole("link", { name: /^الحقيبة/ });
const favouritesIcon = (page: Page) =>
  page.getByRole("banner").getByRole("link", { name: /^المفضلة/ });
const heart = (page: Page, name: string) =>
  card(page, name).getByRole("button", { name: new RegExp(`${name}.*مفضلة`) });

/** Her lists have arrived, so a tap is sent at once and survives a reload. */
async function openShelf(page: Page) {
  const lists = page.waitForResponse((answer) => /\/shopper(\/import)?$/.test(answer.url()));
  await page.goto(shelf.path);
  await lists;
}

async function addFromCard(page: Page, name: string) {
  await card(page, name).hover();
  await card(page, name).getByRole("button", { name: "أضيفي إلى الحقيبة" }).click();
}

test("hearts and the bag survive a reload and a new page in the same browser", async ({
  browser,
}) => {
  const context = await browser.newContext({ ...devices["Desktop Chrome"], colorScheme: "light" });
  const page = await context.newPage();
  await openShelf(page);
  await heart(page, names.dress).click();
  await heart(page, names.scarf).click();
  await addFromCard(page, names.dress);
  await expect(bagIcon(page)).toHaveAccessibleName("الحقيبة ١");
  await expect(favouritesIcon(page)).toHaveAccessibleName("المفضلة ٢");

  const [guest] = await context.cookies(`${storefront}/api/v1`);
  expect(guest).toMatchObject({ name: "guest_id", httpOnly: true, sameSite: "Lax" });
  expect(await page.evaluate(() => localStorage.getItem("dk-shop"))).toBeNull();

  await page.reload();
  await expect(bagIcon(page)).toHaveAccessibleName("الحقيبة ١");
  await expect(heart(page, names.dress)).toHaveAttribute("aria-pressed", "true");
  await page.close();

  // Closed and opened again: only the browser's saved cookies come back.
  const later = await browser.newContext({ storageState: await context.storageState() });
  await context.close();
  const reopened = await later.newPage();
  await openShelf(reopened);
  await expect(bagIcon(reopened)).toHaveAccessibleName("الحقيبة ١");
  await expect(favouritesIcon(reopened)).toHaveAccessibleName("المفضلة ٢");
  await later.close();
});

test("another tab's changes arrive when she comes back", async ({ browser }) => {
  const context = await browser.newContext({ ...devices["Desktop Chrome"], colorScheme: "light" });
  const first = await context.newPage();
  await openShelf(first);
  await addFromCard(first, names.dress);
  await expect(bagIcon(first)).toHaveAccessibleName("الحقيبة ١");
  const second = await context.newPage();
  await openShelf(second);
  await addFromCard(second, names.dress);
  await expect(bagIcon(second)).toHaveAccessibleName("الحقيبة ٢");
  await first.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect(bagIcon(first)).toHaveAccessibleName("الحقيبة ٢");
  await context.close();
});

test("the lists that the shop used to keep in the browser are taken over once", async ({
  browser,
}) => {
  const [dress, scarf] = products;
  if (!dress || !scarf) throw new Error("No products");
  const context = await browser.newContext({ ...devices["Desktop Chrome"], colorScheme: "light" });
  const page = await context.newPage();
  const imports: string[] = [];
  page.on("request", (request) => {
    if (request.url().endsWith("/shopper/import")) imports.push(request.url());
  });
  await page.route("**/old-shop", (route) => route.fulfill({ body: "", contentType: "text/html" }));
  await page.goto(`${storefront}/old-shop`);
  await page.evaluate(
    (entry) => localStorage.setItem("dk-shop", entry),
    JSON.stringify({ version: 1, favourites: [scarf.id], cart: { [dress.variantId]: 3 } }),
  );

  await openShelf(page);
  await expect(bagIcon(page)).toHaveAccessibleName("الحقيبة ٣");
  await expect(heart(page, names.scarf)).toHaveAttribute("aria-pressed", "true");
  await expect.poll(() => page.evaluate(() => localStorage.getItem("dk-shop"))).toBeNull();

  await openShelf(page);
  await expect(bagIcon(page)).toHaveAccessibleName("الحقيبة ٣");
  expect(imports).toHaveLength(1);
  await context.close();
});

test("without cookies nothing is kept, and a message says why", async ({ browser }) => {
  const context = await browser.newContext({ ...devices["Desktop Chrome"], colorScheme: "light" });
  await context.addInitScript(() =>
    Object.defineProperty(Navigator.prototype, "cookieEnabled", { get: () => false }),
  );
  const page = await context.newPage();
  await page.goto(shelf.path);
  const message = page.getByText("الحقيبة والمفضلة تحتاجان إلى ملفات تعريف الارتباط");
  await addFromCard(page, names.dress);
  await expect(message).toBeVisible();
  await expect(bagIcon(page)).toHaveAccessibleName("الحقيبة");
  await message.locator("..").getByRole("button").click();
  await expect(message).toBeHidden();

  await heart(page, names.dress).click();
  await expect(message).toBeVisible();
  await expect(heart(page, names.dress)).toHaveAttribute("aria-pressed", "false");
  expect(await context.cookies(`${storefront}/api/v1`)).toEqual([]);
  await context.close();
});

/** Raises, checks and removes in the drawer, then finds the bag as she left it on its page and after reopening. */
for (const device of ["Desktop Chrome", "Pixel 7"] as const) {
  test(`a guest fills, changes and keeps her bag on ${device} (US1)`, async ({ browser }) => {
    test.slow();
    const context = await browser.newContext({ ...devices[device], colorScheme: "light" });
    const page = await context.newPage();
    await openShelf(page);
    const drawer = page.getByRole("dialog", { name: "حقيبتكِ" });
    const line = (within: Page | typeof drawer, name: string) =>
      within.getByRole("listitem").filter({ hasText: name });

    await test.step("an add does not open the drawer", async () => {
      await addFromCard(page, names.dress);
      await expect(bagIcon(page)).toHaveAccessibleName("الحقيبة ١");
      await addFromCard(page, names.scarf);
      await expect(bagIcon(page)).toHaveAccessibleName("الحقيبة ٢");
      await expect(drawer).toBeHidden();
    });

    await test.step("the icon opens it, newest line first", async () => {
      await bagIcon(page).click();
      await expect(drawer).toBeVisible();
      await expect(drawer.getByRole("heading", { level: 3 }).first()).toHaveText(names.scarf);
      await expect(drawer.getByText("١٬٥٠٠ ج.م")).toBeVisible();
      await expect(page).toHaveURL(shelf.path);
    });

    await test.step("raise one, remove the other", async () => {
      const more = line(drawer, names.dress).getByRole("button", { name: "زيادة" });
      await more.click();
      await more.click();
      await expect(drawer.getByText("٣٬٩٠٠ ج.م")).toBeVisible();
      await expect(bagIcon(page)).toHaveAttribute("aria-label", "الحقيبة ٤");
      await drawer.getByRole("button", { name: `إزالة ${names.scarf}` }).click();
      await expect(line(drawer, names.scarf)).toHaveCount(0);
      await expect(line(drawer, names.dress)).toBeFocused();
      await expect(drawer.getByText("٣٬٦٠٠ ج.م").last()).toBeVisible();
    });

    await test.step("Escape closes it and gives the focus back to the icon", async () => {
      await page.keyboard.press("Escape");
      await expect(drawer).toBeHidden();
      await expect(bagIcon(page)).toBeFocused();
    });

    await test.step("View bag opens the page and closes the drawer", async () => {
      await bagIcon(page).click();
      await drawer.getByRole("link", { name: "عرض الحقيبة" }).click();
      await expect(page).toHaveURL(`${storefront}/ar/cart`);
      await expect(page.getByRole("heading", { level: 1, name: "حقيبتكِ" })).toBeVisible();
      await expect(drawer).toBeHidden();
      await expect(line(page, names.dress).getByRole("status")).toHaveText("٣");
      // On its own page the icon only leads here.
      await bagIcon(page).click();
      await expect(drawer).toBeHidden();
      expect(await page.locator('meta[name="robots"]').getAttribute("content")).toContain(
        "noindex",
      );
    });

    await test.step("closed and opened again, the bag is as she left it", async () => {
      const later = await browser.newContext({
        ...devices[device],
        storageState: await context.storageState(),
      });
      const reopened = await later.newPage();
      await reopened.goto(`${storefront}/ar/cart`);
      await expect(line(reopened, names.dress).getByRole("status")).toHaveText("٣");
      await reopened.getByRole("button", { name: `إزالة ${names.dress}` }).click();
      await expect(reopened.getByRole("heading", { name: "حقيبتكِ فارغة" })).toBeVisible();
      await expect(reopened.getByRole("link", { name: "تصفّحي الجديد" })).toBeFocused();
      await later.close();
    });
    await context.close();
  });
}

test("the bag says what changed since she filled it, until she has seen it (US3)", async ({
  browser,
}) => {
  test.slow();
  const admin = await browser.newPage({ baseURL: dashboardUrl });
  await signIn(admin);
  const run = Date.now().toString(36);
  const pieces = { cheaper: "فستان تغيّر سعره", fewer: "فستان قلّ عدده", gone: "فستان مؤرشف" };
  const made = new Map<string, { id: number; variantId: number }>();
  for (const name of Object.values(pieces)) {
    const id = await makeProduct(
      admin,
      shelf.categoryId,
      { ar: name, en: `Notice ${made.size} ${run}` },
      { stock: 20, publish: true, picture: true, price: 1200 },
    );
    const [variant] = (await read<ProductView>(admin, `/products/${id}`)).variants;
    if (!variant) throw new Error("The product has no variant");
    made.set(name, { id, variantId: variant.id });
    products.push({ id, variantId: variant.id }); // Deleted with the others.
  }
  const piece = (name: string) => {
    const found = made.get(name);
    if (!found) throw new Error(`No product ${name}`);
    return found;
  };

  const context = await browser.newContext({ ...devices["Pixel 7"], colorScheme: "light" });
  const page = await context.newPage();
  await page.goto(`${storefront}/ar/cart`);
  // Two of each: 7,200.
  for (const { variantId } of made.values()) {
    const added = await page.request.post(`${storefront}/api/v1/cart/items`, {
      data: { variantId, quantity: 2 },
    });
    expect(added.ok(), await added.text()).toBe(true);
  }

  await test.step("an admin changes a price, lowers a stock and archives a product", async () => {
    const { id, variantId } = piece(pieces.fewer);
    const cheaper = await read<ProductView>(admin, `/products/${piece(pieces.cheaper).id}`);
    const answers = [
      await api(admin, "PUT", `/products/${cheaper.id}`, { ...cheaper, price: 1100 }),
      await api(admin, "POST", `/variants/${variantId}/stock-adjust`, {
        change: -19,
        reason: "Correction",
        note: null,
      }),
      await api(admin, "POST", `/products/${piece(pieces.gone).id}/archive`),
    ];
    for (const answer of answers) expect(answer.ok(), `${id}: ${await answer.text()}`).toBe(true);
  });

  const drawer = page.getByRole("dialog", { name: "حقيبتكِ" });
  const line = (name: string) => drawer.getByRole("listitem").filter({ hasText: name });
  const priceNotice = "تغيّر السعر: ١٬١٠٠ ج.م للقطعة بدلًا من ١٬٢٠٠ ج.م";
  const quantityNotice = "قلّلنا الكمية من ٢ إلى ١، فهذا كل ما بقي";
  const goneNotice = "لم يعد متاحًا. أزيليه من حقيبتكِ";
  /** 2 × 1,100 and 1 × 1,200; the archived one costs nothing. */
  const subtotal = drawer.getByRole("definition").filter({ hasText: "٣٬٤٠٠ ج.م" });

  await test.step("each line has its notice and the subtotal is current", async () => {
    await page.goto(shelf.path);
    await bagIcon(page).click();
    await expect(line(pieces.cheaper).getByText(priceNotice)).toBeVisible();
    await expect(line(pieces.fewer).getByText(quantityNotice)).toBeVisible();
    await expect(line(pieces.gone).getByText(goneNotice)).toBeVisible();
    await expect(line(pieces.gone).getByRole("button")).toHaveCount(1);
    await expect(subtotal).toBeVisible();
    await expect(bagIcon(page)).toHaveAttribute("aria-label", "الحقيبة ٥");
  });

  await test.step("coming back to the page reads the bag again and keeps them", async () => {
    const again = page.waitForResponse((answer) => /\/cart\?lang=ar$/.test(answer.url()), {
      timeout: 5000,
    });
    await page.evaluate(() =>
      document.dispatchEvent(new Event("visibilitychange", { bubbles: true })),
    );
    await again;
    await expect(drawer.getByText(priceNotice)).toBeVisible();
    await expect(drawer.getByText(quantityNotice)).toBeVisible();
  });

  await test.step("closed and opened again, only the archived line still says so", async () => {
    const seen = page.waitForResponse((answer) => answer.url().endsWith("/cart/seen"), {
      timeout: 5000,
    });
    await page.keyboard.press("Escape");
    expect((await seen).status()).toBe(204);
    await expect(drawer).toBeHidden();
    await bagIcon(page).click();
    await expect(drawer.getByText(goneNotice)).toBeVisible();
    await expect(drawer.getByText(priceNotice)).toHaveCount(0);
    await expect(drawer.getByText(quantityNotice)).toHaveCount(0);
    await expect(line(pieces.fewer).getByRole("status")).toHaveText("١");
    await expect(subtotal).toBeVisible();
  });

  await context.close();
  await admin.close();
});

for (const device of ["Desktop Chrome", "Pixel 7"] as const) {
  test(`shipping becomes free at exactly the threshold on ${device} (US5)`, async ({
    browser,
    page: owner,
  }) => {
    test.slow();
    await signIn(owner);
    const { shipping: before } = await read<AdminSettings>(owner, "/settings");
    const fees = [50, 70, 90];
    const saved = await api(owner, "PUT", "/settings/shipping", {
      ...before,
      freeShippingThreshold: 1500,
      governorates: before.governorates.map((governorate, index) => {
        const shippingFee = fees[index];
        return shippingFee === undefined
          ? { ...governorate, isActive: false }
          : { ...governorate, isActive: true, shippingFee, deliveryDaysMin: 1, deliveryDaysMax: 3 };
      }),
    });
    expect(saved.ok()).toBe(true);
    const { shipping } = (await saved.json()) as AdminSettings;
    const context = await browser.newContext({ ...devices[device], colorScheme: "light" });
    try {
      const page = await context.newPage();
      await openShelf(page);
      await addFromCard(page, names.dress);
      await expect(bagIcon(page)).toHaveAccessibleName("الحقيبة ١");
      await addFromCard(page, names.accessory);
      await expect(bagIcon(page)).toHaveAccessibleName("الحقيبة ٢");
      await bagIcon(page).click();

      const drawer = page.getByRole("dialog", { name: "حقيبتكِ" });
      const label = "التقدّم نحو الشحن المجاني";
      const remaining = "أضيفي ٢٠٠ ج.م للشحن المجاني";
      await expect(drawer.getByText("يبدأ من ٥٠ ج.م")).toBeVisible();
      await expect(drawer.getByRole("progressbar", { name: label })).toHaveAttribute(
        "aria-valuetext",
        remaining,
      );
      await drawer.getByRole("link", { name: "عرض الحقيبة" }).click();
      await expect(page).toHaveURL(`${storefront}/ar/cart`);
      await expect(drawer).toBeHidden();
      const bagPage = page.getByRole("main");
      await expect(bagPage.getByText(remaining)).toBeVisible();

      const more = bagPage
        .getByRole("listitem")
        .filter({ hasText: names.accessory })
        .getByRole("button", { name: "زيادة" });
      await more.click();
      await more.click();
      await expect(page.getByText("١٬٥٠٠ ج.م", { exact: true })).toBeVisible();
      await expect(page.getByText("مجاني", { exact: true })).toBeVisible();
      await expect(page.getByText("شحنكِ مجاني")).toBeVisible();
      await expect(page.getByRole("progressbar")).toHaveCount(0);
    } finally {
      await context.close();
      const restored = await api(owner, "PUT", "/settings/shipping", {
        ...before,
        version: shipping.version,
      });
      expect(restored.ok()).toBe(true);
    }
  });
}

for (const device of ["Desktop Chrome", "Pixel 7"] as const) {
  test(`she uses a discount code in her bag on ${device} (012, US2)`, async ({
    browser,
    page: owner,
  }) => {
    test.slow();
    await signIn(owner);
    const code = await makeCoupon(owner, { minSubtotal: 1500 });

    const context = await browser.newContext({ ...devices[device], colorScheme: "light" });
    const page = await context.newPage();
    await openShelf(page);
    // 1,200 and 3 × 100.
    for (const [index, quantity] of [
      [0, 1],
      [2, 3],
    ] as const) {
      const added = await page.request.post(`${storefront}/api/v1/cart/items`, {
        data: { variantId: products[index]?.variantId, quantity },
      });
      expect(added.ok(), await added.text()).toBe(true);
    }

    const drawer = page.getByRole("dialog", { name: "حقيبتكِ" });
    const bagPage = page.getByRole("main");
    type Bag = typeof drawer;
    const amount = (bag: Bag, label: string) => bag.locator("dl > div").filter({ hasText: label });
    const opener = (bag: Bag) => bag.getByRole("button", { name: "عندكِ كود خصم؟" });
    const field = (bag: Bag) => bag.getByRole("textbox", { name: "كود الخصم" });
    const remove = (bag: Bag) => bag.getByRole("button", { name: `إزالة الكود ${code}` });
    const discounted = async (bag: Bag) => {
      await expect(amount(bag, "المجموع الفرعي")).toContainText("١٬٥٠٠ ج.م");
      await expect(amount(bag, `الخصم (${code})`)).toContainText("−٣٠٠ ج.م");
      await expect(amount(bag, "المجموع بعد الخصم")).toContainText("١٬٢٠٠ ج.م");
      await expect(bag.getByText("عرض العيد")).toBeVisible();
    };

    await test.step("a wrong code says so in the drawer and stays in the field", async () => {
      await bagIcon(page).click();
      await opener(drawer).click();
      await expect(field(drawer)).toBeFocused();
      await field(drawer).fill("WRONG-1");
      await drawer.getByRole("button", { name: "تطبيق" }).click();
      await expect(field(drawer)).toHaveAccessibleDescription("الكود غير صالح");
      await expect(field(drawer)).toHaveValue("WRONG-1");
      await expect(amount(drawer, "المجموع بعد الخصم")).toHaveCount(0);
    });

    await test.step("the right one takes 300 off", async () => {
      await field(drawer).fill(code.toLowerCase());
      await drawer.getByRole("button", { name: "تطبيق" }).click();
      await discounted(drawer);
      await expect(field(drawer)).toHaveCount(0);
    });

    await test.step("the bag page shows the same, also after a reload", async () => {
      await drawer.getByRole("link", { name: "عرض الحقيبة" }).click();
      await expect(page).toHaveURL(`${storefront}/ar/cart`);
      await expect(drawer).toBeHidden();
      await discounted(bagPage);
      await page.reload();
      await discounted(bagPage);
    });

    await test.step("a smaller bag makes it wait, and the discount comes back by itself", async () => {
      const line = bagPage.getByRole("listitem").filter({ hasText: names.accessory });
      await line.getByRole("button", { name: "إنقاص" }).click();
      await expect(bagPage.getByText("أضيفي ١٠٠ ج.م لاستخدام الكود")).toBeVisible();
      await expect(amount(bagPage, "المجموع الفرعي")).toContainText("١٬٤٠٠ ج.م");
      await expect(amount(bagPage, `الخصم (${code})`)).toHaveCount(0);
      await expect(remove(bagPage)).toBeVisible();
      await line.getByRole("button", { name: "زيادة" }).click();
      await discounted(bagPage);
    });

    await test.step("with the keyboard alone she removes it and uses it again", async () => {
      await remove(bagPage).focus();
      await page.keyboard.press("Enter");
      await expect(opener(bagPage)).toBeFocused();
      await expect(amount(bagPage, `الخصم (${code})`)).toHaveCount(0);
      await expect(amount(bagPage, "المجموع الفرعي")).toContainText("١٬٥٠٠ ج.م");
      await page.keyboard.press("Enter");
      await expect(field(bagPage)).toBeFocused();
      await page.keyboard.type(code);
      await page.keyboard.press("Enter");
      await discounted(bagPage);
      // The focus is on the chip, and its button is the next stop.
      await page.keyboard.press("Tab");
      await expect(remove(bagPage)).toBeFocused();
    });
    await context.close();
  });
}

test("the bag icon is a link without JavaScript", async ({ browser }) => {
  const context = await browser.newContext({
    ...devices["Desktop Chrome"],
    javaScriptEnabled: false,
  });
  const page = await context.newPage();
  await page.goto(`${storefront}/ar`);
  await bagIcon(page).click();
  await expect(page).toHaveURL(`${storefront}/ar/cart`);
  await expect(page.getByRole("heading", { level: 1, name: "حقيبتكِ" })).toBeVisible();
  await context.close();
});
