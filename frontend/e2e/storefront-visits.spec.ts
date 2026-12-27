import { devices, expect, type Page, test } from "@playwright/test";
import { newPhone, registerCustomer, storefront } from "./support/customer";
import { openShop, saveAddress } from "./support/orders";

/** 016 FR-005: the shop counts pages and steps of a sale, and nothing of what she typed reaches the counter. */
test.describe.configure({ mode: "default" });

const dress = "فستان الزيارات";
const NAME = "رقية المنشاوي";
const WORD = "الزيارات";
let shop: Awaited<ReturnType<typeof openShop>>;

test.beforeAll(async ({ browser }) => {
  test.setTimeout(120_000);
  const id = process.env.ANALYTICS_WEBSITE_ID;
  expect(id, "Build and run the storefront with an ANALYTICS_WEBSITE_ID").toBeTruthy();
  shop = await openShop(browser, { [dress]: 1200 });
});
test.afterAll(async () => {
  await shop.close();
});

interface Visit {
  type: string;
  payload: { url: string; name?: string; referrer?: string };
}

/** What the page tells the counter, whose place this takes. `refuse` is an address that something blocks. */
async function watchVisits(page: Page, { refuse = false } = {}) {
  const bodies: string[] = [];
  await page.context().route("**/visits", (route) => {
    bodies.push(route.request().postData() ?? "");
    return refuse ? route.abort("blockedbyclient") : route.fulfill({ status: 200 });
  });
  const visits = () => bodies.map((body) => JSON.parse(body) as Visit);
  return {
    bodies,
    events: () => visits().flatMap(({ payload }) => payload.name ?? []),
    views: () => visits().flatMap(({ payload }) => (payload.name ? [] : payload.url)),
    referrers: () => visits().flatMap(({ payload }) => payload.referrer ?? []),
  };
}

test("from the home page to a placed order", async ({ browser }) => {
  test.setTimeout(180_000);
  const code = await shop.makeCoupon();
  const phone = newPhone();
  const context = await browser.newContext({ ...devices["Pixel 7"], baseURL: storefront });
  await registerCustomer(context, phone, NAME);
  await saveAddress(context, "بيت الزيارات");
  const page = await context.newPage();
  const { bodies, events, views, referrers } = await watchVisits(page);
  const { path } = shop.piece(dress);

  await test.step("she arrives from another site", async () => {
    await page.goto("/ar?utm_source=somebody", {
      referer: `https://www.google.com/search?q=${encodeURIComponent(WORD)}`,
    });
    await expect.poll(views).toEqual(["/ar"]);
    // Chrome itself sends no more than the site, and the shop would not pass on more.
    expect(referrers()).toEqual(["https://www.google.com"]);
  });

  await test.step("she searches and chooses the first result", async () => {
    await page.goto(`/ar/search?q=${encodeURIComponent(WORD)}`);
    await expect.poll(events).toEqual(["search"]);
    await page.getByRole("main").getByRole("link", { name: dress }).first().click();
    await expect(page).toHaveURL(new RegExp(`${path}(\\?|$)`));
    await expect.poll(views).toEqual(["/ar", "/ar/search", path]);
  });

  await test.step("she adds it and uses a code", async () => {
    await page.getByRole("button", { name: "أضيفي إلى الحقيبة" }).first().click();
    await expect.poll(events).toEqual(["search", "add_to_bag"]);
    await page.goto("/ar/cart");
    const bag = page.getByRole("main");
    await bag.getByRole("button", { name: "عندكِ كود خصم؟" }).click();
    await bag.getByRole("textbox", { name: "كود الخصم" }).fill("NOT-A-CODE");
    await bag.getByRole("button", { name: "تطبيق" }).click();
    await expect(bag.getByRole("textbox", { name: "كود الخصم" })).toHaveAccessibleDescription(
      /الكود غير صالح/,
    );
    await bag.getByRole("textbox", { name: "كود الخصم" }).fill(code);
    await bag.getByRole("button", { name: "تطبيق" }).click();
    await expect.poll(events).toEqual(["search", "add_to_bag", "coupon_applied"]);
  });

  let number = "";
  await test.step("she orders and looks at her order", async () => {
    await page.getByRole("main").getByRole("link", { name: "إتمام الطلب" }).click();
    await page
      .getByRole("textbox", { name: "ملاحظة على الطلب (اختياري)" })
      .fill("اتصلي بنور قبل الوصول");
    await page.getByRole("button", { name: "تأكيد الطلب" }).click();
    await expect(page).toHaveURL(/\/checkout\/success\/DK-/);
    number = new URL(page.url()).pathname.split("/").at(-1) ?? "";
    await page.getByRole("link", { name: "تتبّعي الطلب" }).click();
    await expect(page).toHaveURL(new RegExp(`/ar/account/orders/${number}$`));
    await expect
      .poll(views)
      .toEqual([
        "/ar",
        "/ar/search",
        path,
        "/ar/cart",
        "/ar/checkout",
        "/ar/checkout/success/[number]",
        "/ar/account/orders/[number]",
      ]);
  });

  await test.step("every step was counted once, without anything of hers", () => {
    expect(events()).toEqual([
      "search",
      "add_to_bag",
      "coupon_applied",
      "begin_checkout",
      "order_placed",
    ]);
    const everything = bodies.map(decodeURIComponent).join("\n").toLowerCase();
    for (const hers of [number, code, "NOT-A-CODE", WORD, phone, "نور", "utm_", "?"])
      expect(everything).not.toContain(hers.toLowerCase());
    for (const word of NAME.split(" ")) expect(everything).not.toContain(word);
  });
  expect((await context.cookies()).map(({ name }) => name)).not.toContainEqual(
    expect.stringMatching(/umami|visit/),
  );
  await context.close();
});

test("an address that no page has is not counted", async ({ page }) => {
  const { bodies } = await watchVisits(page);
  await page.goto(`/ar/${encodeURIComponent(NAME)}/01012345678`);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await page.waitForLoadState("networkidle");
  expect(bodies).toEqual([]);
});

test("the shop works the same when the counter is blocked", async ({ page }) => {
  const broken: string[] = [];
  page.on("pageerror", ({ message }) => broken.push(message));
  const { bodies } = await watchVisits(page, { refuse: true });
  await page.goto(shop.piece(dress).path);
  await page.getByRole("button", { name: "أضيفي إلى الحقيبة" }).first().click();
  await expect(
    page.getByRole("banner").getByRole("link", { name: "الحقيبة ١", exact: true }),
  ).toBeVisible();
  await expect.poll(() => bodies.length).toBe(2);
  expect(broken).toEqual([]);
});
