import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { fileURLToPath } from "node:url";
import { type APIResponse, type BrowserContext, expect, type Page, test } from "@playwright/test";
import { asOwner, fillIn, received, saveStore, STORE } from "./support/contact";
import { CODE, newPhone, registerCustomer, storefront } from "./support/customer";
import { dashboardUrl, fillSignIn, signIn } from "./support/dashboard";
import { fillBag, openShop, orderBag, saveAddress } from "./support/orders";
import { watchPolicy } from "./support/policy";
import { replaceTurnstile } from "./support/turnstile";

/** 016 FR-008, on the real API: the policy is there, stops what is foreign and nothing of ours. */
test.describe.configure({ mode: "default" });
// The dashboard loads stored pictures from the API of the tests itself, which has a development certificate.
test.use({ ignoreHTTPSErrors: true });

const dress = "فستان السياسة";
const VIDEO = "https://videos.example/dress.mp4";
const picture = fileURLToPath(
  new URL("../packages/ui/brand/logo-mark-on-white.png", import.meta.url),
);
let shop: Awaited<ReturnType<typeof openShop>>;

test.beforeAll(async ({ browser }) => {
  test.setTimeout(120_000);
  await asOwner(browser, (page) => saveStore(page, STORE));
  shop = await openShop(browser, { [dress]: 900 });
  await shop.change(dress, { videoUrl: VIDEO });
});
test.afterAll(async () => {
  await shop.close();
});

const sourcesOf = (answer: APIResponse, directive: string) =>
  answer
    .headers()
    ["content-security-policy"]?.split("; ")
    .find((each) => each.startsWith(`${directive} `))
    ?.slice(directive.length + 1);

function expectCommonHeaders(answer: APIResponse) {
  expect(answer.headers()).toMatchObject({
    "x-content-type-options": "nosniff",
    "referrer-policy": "strict-origin-when-cross-origin",
    "permissions-policy": "camera=(), microphone=(), geolocation=()",
  });
  expect(answer.headers()).not.toHaveProperty("x-powered-by");
}

/** Goes to the end and back, so whatever loads on the way has loaded. */
async function readWholePage(page: Page) {
  await page.waitForLoadState("networkidle");
  await page.evaluate(async () => {
    for (let y = 0; y < document.body.scrollHeight; y += innerHeight) {
      scrollTo(0, y);
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    scrollTo(0, 0);
  });
  await page.waitForLoadState("networkidle");
}

const isDrawn = (page: Page, selector: string) =>
  expect
    .poll(() =>
      page
        .locator(selector)
        .first()
        .evaluate((image: HTMLImageElement) => image.naturalWidth),
    )
    .toBeGreaterThan(0);

test("every kind of address of the shop has the headers", async ({ request }) => {
  const paths: [path: string, status: number][] = [
    ["/", 307],
    ["/ar", 200],
    ["/en", 200],
    ["/ar/new", 200],
    ["/ar/search?q=dress", 200],
    [shop.piece(dress).path, 200],
    ["/ar/contact", 200],
    ["/ar/login", 200],
    ["/ar/cart", 200],
    ["/ar/favorites", 200],
    ["/ar/reviews", 200],
    ["/ar/checkout", 307],
    ["/ar/nowhere", 404],
    ["/nowhere", 404],
    ["/health", 200],
    ["/robots.txt", 200],
    ["/sitemap.xml", 200],
  ];
  for (const [path, status] of paths)
    await test.step(path, async () => {
      const answer = await request.get(storefront + path, { maxRedirects: 0 });
      expect(answer.status()).toBe(status);
      expectCommonHeaders(answer);
      expect(sourcesOf(answer, "frame-ancestors")).toBe("'none'");
      expect(sourcesOf(answer, "connect-src")).toBe("'self'");
      expect(sourcesOf(answer, "script-src")).toBe(
        "'self' 'unsafe-inline' https://challenges.cloudflare.com",
      );
    });
});

test("every page of the dashboard has them, and a nonce of its own", async ({ request }) => {
  const nonces = new Set<string>();
  const paths: [path: string, status: number, cookie?: string][] = [
    ["/", 307],
    ["/ar", 307],
    ["/ar/login", 200],
    ["/en/login", 200],
    ["/ar/orders", 200, "dk_admin_session=1"],
    ["/ar/settings/store/pages/about", 200, "dk_admin_session=1"],
    ["/ar/nowhere", 404, "dk_admin_session=1"],
    ["/nowhere", 404],
  ];
  for (const [path, status, cookie = ""] of paths)
    await test.step(path, async () => {
      const answer = await request.get(dashboardUrl + path, {
        maxRedirects: 0,
        headers: { cookie },
      });
      expect(answer.status()).toBe(status);
      expectCommonHeaders(answer);
      expect(sourcesOf(answer, "frame-ancestors")).toBe("'none'");
      const scripts = sourcesOf(answer, "script-src") ?? "";
      expect(scripts).toMatch(/^'self' 'nonce-[\w+/=]{20,}' 'strict-dynamic'$/);
      const nonce = /'nonce-([^']+)'/.exec(scripts)?.[1] ?? "";
      expect(nonces.has(nonce), "a nonce is used once").toBe(false);
      nonces.add(nonce);
      if (status === 307) return;

      // A copy that is kept would hold an old nonce.
      expect(answer.headers()["cache-control"]).toContain("no-store");
      const tags = (await answer.text()).match(/<script\b[^>]*>/g) ?? [];
      expect(tags.length).toBeGreaterThan(3);
      expect(tags.filter((tag) => !tag.includes(`nonce="${nonce}"`))).toEqual([]);
    });
});

/** A shopper on a phone whose pages are watched. */
async function shopper(context: BrowserContext) {
  await replaceTurnstile(context, "passes");
  await context.route(VIDEO, (route) => route.fulfill({ contentType: "video/mp4", body: "" }));
  const refused = await watchPolicy(context);
  return { page: await context.newPage(), refused };
}

test("she looks around, joins the newsletter and writes to the shop", async ({ browser }) => {
  test.slow();
  const context = await browser.newContext({ baseURL: storefront });
  const { page, refused } = await shopper(context);

  await test.step("the home page and its newsletter, which asks the shop's own address", async () => {
    await page.goto("/ar");
    await readWholePage(page);
    const form = page.getByRole("form", { name: "اشتركي في نشرتنا" });
    await form.getByRole("textbox").fill("01234567890");
    const joined = page.waitForRequest("**/api/v1/newsletter");
    await form.getByRole("button", { name: "اشتركي" }).click();
    expect(new URL((await joined).url()).origin).toBe(new URL(storefront).origin);
    await expect(form.getByRole("status")).toHaveText(/^شكراً لاشتراكك/);
  });

  await test.step("the contact form, reached from the home page, with its bot check", async () => {
    await page.getByRole("contentinfo").getByRole("link", { name: "تواصلي معنا" }).click();
    await expect(page).toHaveURL("/ar/contact");
    const check = page.waitForResponse("https://challenges.cloudflare.com/**");
    await fillIn(page, `+20${newPhone()}`, "هل يوجد مقاس أكبر؟");
    await check;
    await page.getByRole("button", { name: "إرسال الرسالة" }).click();
    await expect(received(page)).toBeVisible();
  });

  await test.step("the listings, the search and the reviews", async () => {
    for (const path of ["/ar/new", "/ar/best-sellers", "/ar/search?q=فستان", "/ar/reviews"]) {
      await page.goto(path);
      await readWholePage(page);
    }
  });

  await test.step("a piece with its pictures and its video", async () => {
    await page.goto(shop.piece(dress).path);
    await readWholePage(page);
    await isDrawn(page, "[data-gallery-viewport] img");
    const asked = page.waitForRequest(VIDEO);
    await page.locator("video").evaluate((video: HTMLVideoElement) => video.load());
    await page
      .locator("video")
      .evaluate((video: HTMLVideoElement) => void video.play().catch(() => {}));
    await asked;
  });

  expect(refused).toEqual([]);
  await context.close();
});

test("she signs in, orders and looks at her account", async ({ browser }) => {
  test.slow();
  const context = await browser.newContext({ baseURL: storefront });
  const { page, refused } = await shopper(context);

  await test.step("the bag and the sign-in", async () => {
    await page.goto(shop.piece(dress).path);
    await page.getByRole("button", { name: "أضيفي إلى الحقيبة" }).first().click();
    await expect(page.getByRole("banner").getByRole("link", { name: "الحقيبة ١" })).toBeVisible();
    await page.goto("/ar/cart");
    await readWholePage(page);
    await page.goto("/ar/favorites");
    await readWholePage(page);
    await page.goto("/ar/login");
    await page.getByRole("textbox").first().fill(newPhone());
    await page.keyboard.press("Enter");
    await expect(page.getByRole("textbox").first()).toBeVisible();
    await readWholePage(page);
  });

  await test.step("the order", async () => {
    await registerCustomer(context, newPhone(), "منى عادل");
    await saveAddress(context, "المنزل");
    await fillBag(context, [[shop.piece(dress), 1]]);
    await page.goto("/ar/checkout");
    await readWholePage(page);
    await page.getByRole("button", { name: "تأكيد الطلب" }).click();
    await expect(page).toHaveURL(/\/ar\/checkout\/success\/DK-/);
    await readWholePage(page);
  });

  await test.step("her account", async () => {
    const number = new URL(page.url()).pathname.split("/").at(-1);
    for (const path of ["", "/orders", `/orders/${number}`, "/addresses", "/profile"]) {
      await page.goto(`/ar/account${path}`);
      await readWholePage(page);
    }
  });

  expect(refused).toEqual([]);
  await context.close();
});

test("the shop talks to nobody else", async ({ browser }) => {
  const context = await browser.newContext({ baseURL: storefront });
  await context.route("https://elsewhere.example/**", (route) => route.fulfill({ body: "" }));
  const refused = await watchPolicy(context);
  const page = await context.newPage();
  await page.goto("/ar");

  await page.evaluate(async () => {
    await fetch("https://elsewhere.example/words").catch(() => {});
    for (const [tag, address] of [
      ["script", "src"],
      ["iframe", "src"],
      ["img", "src"],
    ] as const) {
      const element = document.createElement(tag);
      element.setAttribute(address, `https://elsewhere.example/${tag}`);
      document.body.append(element);
    }
  });

  await expect
    .poll(() => refused.map((each) => each.split(" ")[0]).toSorted())
    .toEqual(["connect-src", "frame-src", "img-src", "script-src-elem"]);
  await context.close();
});

test("the dashboard works with its policy", async ({ browser }) => {
  test.slow();
  const customer = await browser.newContext({ baseURL: storefront });
  await registerCustomer(customer, newPhone(), "سارة محمود");
  await saveAddress(customer, "المنزل");
  await fillBag(customer, [[shop.piece(dress), 1]]);
  const number = await orderBag(customer);
  await customer.close();

  const context = await browser.newContext({ baseURL: dashboardUrl });
  const refused = await watchPolicy(context);
  const page = await context.newPage();
  await signIn(page);

  await test.step("every page of the menu", async () => {
    const links = page.getByRole("navigation", { name: "لوحة التحكم" }).getByRole("link");
    const addresses = await links.evaluateAll((all) =>
      all.map((link) => (link as HTMLAnchorElement).pathname),
    );
    expect(addresses.length).toBeGreaterThan(12);
    for (const address of addresses) {
      await page.goto(address);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await readWholePage(page);
    }
  });

  await test.step("a product with its stored picture", async () => {
    await page.goto(`/ar/catalog/products/${shop.piece(dress).id}/edit`);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await isDrawn(page, 'main img[src*="/uploads/"]');
    await readWholePage(page);
  });

  await test.step("an order and its printed page", async () => {
    await page.goto("/ar/orders");
    await page.getByRole("link", { name: number }).first().click();
    await expect(page).toHaveURL(/\/ar\/orders\/\d+$/);
    await readWholePage(page);
    await page.goto(`/ar/print${new URL(page.url()).pathname.slice(3)}/invoice`);
    await readWholePage(page);
    await expect(page.getByText(number).first()).toBeVisible();
  });

  await test.step("the page editor, with a picture that is chosen, sent and shown", async () => {
    await page.goto("/ar/settings/store/pages/about");
    // Slow enough to see the picture from her own machine first.
    await page.route("**/api/v1/admin/uploads/images", async (route) => {
      await isDrawn(page, 'main img[src^="blob:"]');
      await route.continue();
    });
    await page.getByLabel(/^(اختيار|تغيير الصورة|اختيار صورة): صورة الغلاف/).setInputFiles(picture);
    await isDrawn(page, 'main img[src*="/uploads/"]');
    await page.getByRole("textbox", { name: "المحتوى", exact: true }).click();
    await page.keyboard.type("دار خديجة");
    await page.getByRole("button", { name: "صورة", exact: true }).click();
    const dialog = page.getByRole("dialog");
    await dialog.locator('input[type="file"]').setInputFiles(picture);
    await dialog.getByLabel("وصف الصورة").fill("شعار دار خديجة");
    await expect(dialog.getByRole("button", { name: "إزالة الصورة" })).toBeVisible();
    await dialog.getByRole("button", { name: "وضع الصورة في المحتوى" }).click();
    await isDrawn(page, '[contenteditable] img[alt="شعار دار خديجة"]');
  });

  expect(refused).toEqual([]);
  await context.close();
});

test("the dashboard's own first script runs, so nothing flashes in the wrong colours", async ({
  browser,
}) => {
  const context = await browser.newContext({ baseURL: dashboardUrl, colorScheme: "dark" });
  // Without the files of Next.js, only what is written into the page can set the colours.
  await context.route("**/_next/static/**/*.js", (route) => route.abort());
  const page = await context.newPage();
  await page.goto("/ar/login");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await context.close();
});

test("a script that somebody writes into a page of the dashboard does not run", async ({
  browser,
}) => {
  const context = await browser.newContext({ baseURL: dashboardUrl });
  const refused = await watchPolicy(context);
  const page = await context.newPage();
  await page.route("**/ar/login", async (route) => {
    const response = await route.fetch();
    const written = `<script>window.hacked = true</script>
      <script src="/_next/static/written.js"></script>
      <img src="/none.png" alt="" onerror="window.hacked = true">`;
    const body = (await response.text()).replace("</body>", `${written}</body>`);
    expect(body).toContain("window.hacked");
    await route.fulfill({ response, body });
  });

  await page.goto("/ar/login");

  await expect
    .poll(() => refused.map((each) => each.split(" on ")[0]).toSorted())
    .toEqual([
      "script-src-attr inline",
      `script-src-elem ${dashboardUrl}/_next/static/written.js`,
      "script-src-elem inline",
    ]);
  expect(await page.evaluate(() => "hacked" in window)).toBe(false);
  // The page itself still works.
  await fillSignIn(page, { email: "nobody@example.com", password: CODE });
  await expect(page.getByRole("alert").first()).toBeVisible();
  await context.close();
});

test("a page of another site cannot show either in a frame", async ({ page }) => {
  const addresses = [`${storefront}/ar`, `${dashboardUrl}/ar/login`];
  // A real server: Chrome stops a page that is only pretended before it asks for the frames.
  const other = createServer((_request, response) =>
    response
      .setHeader("content-type", "text/html")
      .end(addresses.map((address) => `<iframe src="${address}"></iframe>`).join("")),
  );
  await new Promise<void>((resolve) => other.listen(0, "127.0.0.1", resolve));
  const complaints: string[] = [];
  page.on("console", (message) => complaints.push(message.text()));

  try {
    await page.goto(`http://127.0.0.1:${(other.address() as AddressInfo).port}/`);
    await expect
      .poll(() => complaints.filter((text) => text.includes("frame-ancestors 'none'")).length)
      .toBe(2);
    for (const frame of page.frames().slice(1)) expect(await frame.locator("main").count()).toBe(0);
  } finally {
    other.close();
  }
});
