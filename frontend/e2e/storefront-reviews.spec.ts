import { type Browser, type BrowserContext, expect, type Page, test } from "@playwright/test";
import type { components } from "../packages/api-client/src/schema";
import { cookieNames, newPhone, registerCustomer, storefront } from "./support/customer";
import { fillBag, openShop, orderBag, type Piece, saveAddress } from "./support/orders";
import { inStore } from "./support/storefront";

const phone = (browser: Browser) =>
  browser.newContext({
    baseURL: storefront,
    viewport: { width: 390, height: 844 },
    colorScheme: "light",
  });

const block = (page: Page) => page.getByRole("region", { name: "تقييم المنتج" });
const press = (page: Page, button: string) =>
  block(page).getByRole("button", { name: button, exact: true }).click();
const thanks = (page: Page) => block(page).getByText("شكراً لتقييمكِ");

/** Her review as the server has it. */
async function mine(context: BrowserContext, { id }: Piece) {
  const answer = await context.request.get(`${storefront}/api/v1/products/${id}/my-review?lang=ar`);
  expect(answer.ok(), await answer.text()).toBe(true);
  return ((await answer.json()) as components["schemas"]["MyReviewState"]).review;
}

/** The product's own figures. The page shows them from three ratings on. */
async function figures(context: BrowserContext, { path }: Piece) {
  const slug = path.split("/").at(-1);
  const answer = await context.request.get(`${storefront}/api/v1/products/by-slug/${slug}?lang=ar`);
  expect(answer.ok(), await answer.text()).toBe(true);
  return ((await answer.json()) as components["schemas"]["ProductDetailAnswer"]).product?.rating;
}

/** Sends a review from this browser, without the screens. */
async function rate(context: BrowserContext, { id }: Piece, rating: number, comment?: string) {
  const sent = await context.request.put(`${storefront}/api/v1/products/${id}/my-review`, {
    data: { rating, comment },
  });
  expect(sent.ok(), await sent.text()).toBe(true);
}

/** Another visitor who gives five stars. */
async function someoneRates(browser: Browser, piece: Piece, comment?: string) {
  const context = await browser.newContext({ baseURL: storefront });
  await rate(context, piece, 5, comment);
  await context.close();
}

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

test("a guest rates a product with the keyboard, changes it and deletes it (US1)", async ({
  browser,
}) => {
  test.slow();
  const shop = await openShop(browser, { "عباية التقييم": 900 });
  const piece = shop.piece("عباية التقييم");
  const context = await phone(browser);

  try {
    // With hers there are three, and from then on the shop shows the figures.
    await someoneRates(browser, piece);
    await someoneRates(browser, piece);
    const page = await context.newPage();
    const shift = await watchShifts(page);

    await test.step("the block opens in its own place, and nothing is asked before", async () => {
      const asked: string[] = [];
      page.on("request", (request) => {
        if (request.url().includes("my-review")) asked.push(request.method());
      });
      await page.goto(piece.path);
      await expect(page.getByRole("heading", { level: 1, name: piece.name })).toBeVisible();
      await expect(block(page).getByText("كوني من أوائل من يقيّم هذا المنتج.")).toBeAttached();
      expect(asked).toEqual([]);

      const opener = block(page).getByRole("button", { name: "قيّمي المنتج" });
      await opener.focus();
      await page.keyboard.press("Enter");
      await expect(page.getByRole("radio", { name: "نجمة واحدة" })).toBeFocused();
      expect(asked).toEqual(["GET"]);
      expect(await cookieNames(context)).not.toContain("guest_id");
    });

    await test.step("a comment with a link is refused and stays", async () => {
      // To the left is one star more in Arabic.
      for (let star = 0; star < 3; star++) await page.keyboard.press("ArrowLeft");
      await expect(page.getByRole("radio", { name: "٤ نجوم" })).toBeChecked();
      await page.keyboard.press("Tab");
      await page.keyboard.type("قماش جميل example.com");
      await page.keyboard.press("Tab");
      await page.keyboard.press("Enter");
      const comment = page.getByRole("textbox", { name: "تعليقكِ (اختياري)" });
      await expect(comment).toHaveAccessibleDescription(/لا يمكن نشر روابط/);
      await expect(comment).toBeFocused();
      await expect(comment).toHaveValue("قماش جميل example.com");
      expect(await mine(context, piece)).toBeNull();
    });

    await test.step("without the link it is sent, and the thanks take the focus", async () => {
      await page.keyboard.press("End");
      for (let letter = 0; letter < " example.com".length; letter++)
        await page.keyboard.press("Backspace");
      await page.keyboard.press("Tab");
      await page.keyboard.press("Enter");
      await expect(thanks(page)).toBeVisible();
      expect(await thanks(page).evaluate((text) => document.activeElement?.contains(text))).toBe(
        true,
      );
      await expect(block(page).getByText("قيد المراجعة")).toBeVisible();
      expect(await mine(context, piece)).toMatchObject({
        rating: 4,
        comment: "قماش جميل",
        status: "PENDING",
      });
      expect(await figures(context, piece)).toMatchObject({
        count: 3,
        average: 4.67,
        stars: [0, 0, 0, 1, 2],
      });
    });

    await test.step("after a reload the block has the figures and her stars", async () => {
      await inStore(page, piece.path, async () => {
        await expect(block(page).getByText("٤٫٧ من ٥ · ٣ تقييمات")).toBeAttached({ timeout: 2000 });
      });
      await expect(block(page).getByText("٤ نجوم: تقييم واحد")).toBeAttached();
      await press(page, "قيّمي المنتج");
      await expect(block(page).getByRole("img", { name: "٤ من ٥" })).toBeVisible();
      await expect(block(page).getByText("قماش جميل")).toBeVisible();
    });

    await test.step("she changes only the stars", async () => {
      await press(page, "تعديل تقييمكِ");
      await page.getByRole("radio", { name: "نجمتان" }).check();
      await press(page, "حفظ التغيير");
      await expect(thanks(page)).toBeVisible();
      expect(await mine(context, piece)).toMatchObject({ rating: 2, comment: "قماش جميل" });
      expect(await figures(context, piece)).toMatchObject({ count: 3, average: 4 });
    });

    await test.step("she deletes it, after one more question", async () => {
      await press(page, "حذف التقييم");
      await page.getByRole("dialog").getByRole("button", { name: "احذفي التقييم" }).click();
      await expect(page.getByText("تم حذف تقييمكِ")).toBeVisible();
      await expect(block(page).getByRole("button", { name: "قيّمي المنتج" })).toBeFocused();
      expect(await mine(context, piece)).toBeNull();
      expect(await figures(context, piece)).toMatchObject({ count: 2 });
    });

    await test.step("an address that ends in #rate opens the form, and nothing moves", async () => {
      await page.goto(`${piece.path}#rate`);
      // The same page with another end is not loaded again.
      await page.reload();
      await expect(page.getByRole("radio", { name: "نجمة واحدة" })).toBeVisible();
      await expect(block(page)).toBeInViewport();
      await expect(page.getByRole("heading", { name: "تقييم المنتج" })).toBeInViewport();
      expect(await shift()).toBeLessThan(0.01);
    });
  } finally {
    await context.close();
    await shop.close();
  }
});

test("a customer rates what her order brought, from the order itself (US1)", async ({
  browser,
}) => {
  test.slow();
  const shop = await openShop(browser, { "فستان الطلب": 700 });
  const piece = shop.piece("فستان الطلب");
  const context = await phone(browser);

  try {
    await registerCustomer(context, newPhone(), "سارة محمود");
    await saveAddress(context, "المنزل");
    await fillBag(context, [[piece, 1]]);
    const number = await orderBag(context);
    const page = await context.newPage();
    const toRate = page.getByRole("heading", { name: "قيّمي مشترياتكِ" });

    await test.step("an order on its way asks nothing", async () => {
      await page.goto(`/ar/account/orders/${number}`);
      await expect(page.getByRole("heading", { name: "قطعكِ" })).toBeVisible();
      await expect(toRate).toBeHidden();
      await shop.deliver(number);
    });

    await test.step("a delivered one leads to the open form", async () => {
      await page.reload();
      await expect(toRate).toBeVisible();
      await page.getByRole("link", { name: `قيّمي ${piece.name}` }).click();
      await expect(page).toHaveURL(new RegExp(`${piece.path}#rate$`));
      await expect(page.getByRole("radio", { name: "نجمة واحدة" })).toBeVisible();
      await expect(block(page)).toBeInViewport();
    });

    await test.step("her stars are there, with her name and her purchase", async () => {
      await page.getByRole("radio", { name: "٥ نجوم" }).check();
      await press(page, "إرسال التقييم");
      await expect(thanks(page)).toBeVisible();
      expect(await mine(context, piece)).toMatchObject({
        rating: 5,
        name: "سارة م.",
        status: "COUNTED",
        isVerified: true,
      });
    });

    await test.step("back in the order she sees her stars and may change them", async () => {
      await page.goBack();
      await expect(toRate).toBeVisible();
      await expect(page.getByRole("img", { name: "٥ من ٥" })).toBeVisible();
      await page.getByRole("link", { name: `تعديل تقييم ${piece.name}` }).click();
      await press(page, "تعديل تقييمكِ");
      await expect(page.getByRole("radio", { name: "٥ نجوم" })).toBeChecked();
    });
  } finally {
    await context.close();
    await shop.close();
  }
});

test("what she sent as a guest is hers after she signs in (US1)", async ({ browser }) => {
  test.slow();
  const shop = await openShop(browser, { "وشاح الزائرة": 300 });
  const piece = shop.piece("وشاح الزائرة");
  const context = await phone(browser);

  try {
    const page = await context.newPage();
    await page.goto(piece.path);
    await press(page, "قيّمي المنتج");
    await page.getByRole("radio", { name: "٤ نجوم" }).check();
    await page.getByRole("textbox", { name: "تعليقكِ (اختياري)" }).fill("لون رائع");
    await press(page, "إرسال التقييم");
    await expect(thanks(page)).toBeVisible();
    const sent = await mine(context, piece);
    expect(sent?.name).toMatch(/^عميلة [٠-٩]{4,}$/);

    await registerCustomer(context, newPhone(), "هدى علي");
    expect(await cookieNames(context)).not.toContain("guest_id");
    await page.reload();
    await press(page, "قيّمي المنتج");

    await expect(block(page).getByRole("img", { name: "٤ من ٥" })).toBeVisible();
    await expect(block(page).getByText("لون رائع")).toBeVisible();
    expect(await mine(context, piece)).toEqual(sent);
  } finally {
    await context.close();
    await shop.close();
  }
});

test("what a guest says is in the shop once it is approved, and gone when it no longer is (US3)", async ({
  browser,
}) => {
  test.slow();
  const shop = await openShop(browser, { "فستان الآراء": 800 });
  const piece = shop.piece("فستان الآراء");
  const context = await phone(browser);
  const words = `خياطة متقنة ومقاس مضبوط ${Date.now().toString(36)}`;

  try {
    const page = await context.newPage();
    const hers = page
      .getByRole("list", { name: "آراء عملائنا" })
      .getByRole("article")
      .filter({ hasText: words });

    await test.step("sent, and nowhere to be seen", async () => {
      await page.goto(piece.path);
      await press(page, "قيّمي المنتج");
      await page.getByRole("radio", { name: "٥ نجوم" }).check();
      await page.getByRole("textbox", { name: "تعليقكِ (اختياري)" }).fill(words);
      await press(page, "إرسال التقييم");
      await expect(thanks(page)).toBeVisible();
      for (const path of ["/ar/reviews", "/ar"]) {
        await page.goto(path);
        await expect(page.getByRole("contentinfo")).toBeAttached();
        await expect(page.getByText(words)).toHaveCount(0);
      }
    });

    await test.step("approved, it is on both pages within a minute (SC-004)", async () => {
      await shop.decide(piece.name, "Approved");
      const start = Date.now();
      await inStore(page, "/ar/reviews", () => expect(hers).toBeVisible({ timeout: 2000 }));
      await expect(hers.getByRole("img", { name: "٥ من ٥" })).toBeVisible();
      await expect(hers.getByText(/^عميلة [٠-٩]{4,}$/)).toBeVisible();
      // What a guest bought cannot be known.
      await expect(hers.getByText("شراء موثّق")).toHaveCount(0);
      await inStore(page, "/ar", () => expect(hers).toBeAttached({ timeout: 2000 }));
      expect(Date.now() - start).toBeLessThan(60_000);
    });

    await test.step("the title and the footer lead to all of them, a card to its piece", async () => {
      // On the words, because Playwright takes the middle of the link to be beside it, where the butterfly appears.
      await page
        .getByRole("heading", { level: 2, name: "آراء عملائنا" })
        .getByText("عملائنا", { exact: true })
        .click();
      await expect(page).toHaveURL("/ar/reviews");
      await expect(page.getByRole("heading", { level: 1, name: "آراء عملائنا" })).toBeVisible();
      await expect(
        page.getByRole("contentinfo").getByRole("link", { name: "آراء عملائنا" }),
      ).toHaveAttribute("href", "/ar/reviews");
      await hers.getByRole("link", { name: `المنتج: ${piece.name}` }).click();
      await expect(page).toHaveURL(piece.path);
    });

    await test.step("back to waiting, it leaves both", async () => {
      await shop.decide(piece.name, "Pending");
      for (const path of ["/ar/reviews", "/ar"])
        await inStore(page, path, async () => {
          await expect(page.getByRole("contentinfo")).toBeAttached({ timeout: 2000 });
          await expect(page.getByText(words)).toHaveCount(0, { timeout: 1000 });
        });
    });
  } finally {
    await context.close();
    await shop.close();
  }
});

test("more reviews load below the first twelve, with and without JavaScript (US3)", async ({
  browser,
}) => {
  test.slow();
  const shop = await openShop(browser, { "حقيبة الآراء": 450 });
  const piece = shop.piece("حقيبة الآراء");
  const context = await phone(browser);
  const plain = await browser.newContext({ baseURL: storefront, javaScriptEnabled: false });
  const run = Date.now().toString(36);
  // As the page has them: the newest first.
  const words = Array.from({ length: 13 }, (_, at) => `رأي ${13 - at} ${run}`);
  const filter = "/ar/reviews?stars=5";
  const cards = (page: Page) =>
    page.getByRole("list", { name: "آراء عملائنا" }).getByRole("article");
  const isThere = async (page: Page, count: number) => {
    for (const [at, text] of words.slice(0, count).entries())
      await expect(cards(page).nth(at)).toContainText(text, { timeout: 2000 });
  };

  try {
    for (const text of words.toReversed()) await someoneRates(browser, piece, text);
    await shop.decide(piece.name, "Approved");
    const page = await context.newPage();

    await test.step("the stars are a filter in the address, and keep the focus", async () => {
      await inStore(page, "/ar/reviews", () => isThere(page, 12));
      const five = page.getByRole("link", { name: "٥ نجوم", exact: true });
      await five.focus();
      await page.keyboard.press("Enter");
      await expect(page).toHaveURL(filter);
      await expect(five).toHaveAttribute("aria-current", "page");
      await expect(five).toBeFocused();
      await expect(cards(page)).toHaveCount(12);
    });

    await test.step("more come below, and the first new one takes the focus", async () => {
      await page.getByRole("link", { name: "اعرضي آراء أكثر" }).focus();
      await page.keyboard.press("Enter");
      await isThere(page, 13);
      await expect(page).toHaveURL(`${filter}&page=2`);
      await expect(cards(page).nth(12).locator(":focus")).toHaveCount(1);
    });

    await test.step("without JavaScript the next page has every earlier one", async () => {
      const page = await plain.newPage();
      await page.goto(filter);
      await expect(cards(page)).toHaveCount(12);
      await page.getByRole("link", { name: "اعرضي آراء أكثر" }).click();
      await expect(page).toHaveURL(`${filter}&page=2`);
      await isThere(page, 13);
    });
  } finally {
    await context.close();
    await plain.close();
    await shop.close();
  }
});

test("she follows her reviews in her account, changes one and deletes them (US4)", async ({
  browser,
}) => {
  test.slow();
  const [coat, shirt, skirt, scarf] = ["معطف منشور", "قميص مرفوض", "تنورة بنجوم فقط", "وشاح ينتظر"];
  const shop = await openShop(browser, { [coat]: 1500, [shirt]: 400, [skirt]: 500, [scarf]: 200 });
  const context = await phone(browser);

  try {
    await registerCustomer(context, newPhone(), "ليلى حسن");
    await rate(context, shop.piece(coat), 5, "قماش دافئ");
    await rate(context, shop.piece(shirt), 1, "لا يعجبني");
    await rate(context, shop.piece(skirt), 3);
    await rate(context, shop.piece(scarf), 4, "لون هادئ");
    await shop.decide(coat, "Approved");
    await shop.decide(shirt, "Declined");
    const page = await context.newPage();
    const list = page.getByRole("main").getByRole("list", { name: "تقييماتي" });
    const titles = list.getByRole("heading", { level: 2 });
    const cardOf = (name: string) =>
      list.getByRole("article").filter({ has: page.getByRole("heading", { name, exact: true }) });

    await test.step("the newest comes first, each with what became of it", async () => {
      await page.goto("/ar/account");
      await page
        .getByRole("navigation", { name: "حسابي" })
        .getByRole("link", { name: "تقييماتي" })
        .click();
      await expect(titles).toHaveText([scarf, skirt, shirt, coat]);
      await expect(cardOf(scarf).getByText("قيد المراجعة", { exact: true })).toBeVisible();
      await expect(cardOf(shirt).getByText("غير منشور", { exact: true })).toBeVisible();
      await expect(cardOf(coat).getByText("منشور", { exact: true })).toBeVisible();
      // Stars alone wait for nobody.
      await expect(cardOf(skirt).getByRole("img", { name: "٣ من ٥" })).toBeVisible();
      await expect(cardOf(skirt).getByText(/^(غير )?منشور$|المراجعة/)).toHaveCount(0);
    });

    await test.step("she changes one on its product's page, and it waits again as the newest", async () => {
      await list.getByRole("link", { name: `تعديل تقييم ${coat}` }).click();
      await expect(page).toHaveURL(`${shop.piece(coat).path}#rate`);
      await press(page, "تعديل تقييمكِ");
      await page.getByRole("textbox", { name: "تعليقكِ (اختياري)" }).fill("قماش دافئ وبطانة ناعمة");
      await press(page, "حفظ التغيير");
      await expect(thanks(page)).toBeVisible();
      await page.goBack();
      await expect(cardOf(coat)).toContainText("قماش دافئ وبطانة ناعمة");
      await expect(cardOf(coat).getByText("قيد المراجعة", { exact: true })).toBeVisible();
      await expect(titles).toHaveText([coat, scarf, skirt, shirt]);
    });

    await test.step("deleting with the keyboard hands the focus on, and never loses it", async () => {
      const erase = async (name: string) => {
        await list.getByRole("button", { name: `حذف تقييم ${name}` }).focus();
        await page.keyboard.press("Enter");
        await page.getByRole("dialog").getByRole("button", { name: "احذفي التقييم" }).focus();
        await page.keyboard.press("Enter");
        await expect(page.getByText("تم حذف تقييمكِ")).toBeVisible();
        await expect(cardOf(name)).toHaveCount(0);
      };
      const isOn = (name: string) => expect(titles.filter({ hasText: name })).toBeFocused();
      await erase(coat);
      await isOn(scarf);
      await erase(shirt);
      await isOn(skirt);
      expect((await figures(context, shop.piece(shirt)))?.count).toBe(0);
      await erase(scarf);
      await isOn(skirt);
      await erase(skirt);
      const main = page.getByRole("main");
      await expect(main.getByRole("link", { name: "تصفّحي الجديد" })).toBeFocused();
      await page.reload();
      await expect(main.getByRole("heading", { name: "لا توجد تقييمات بعد" })).toBeVisible();
    });
  } finally {
    await context.close();
    await shop.close();
  }
});
