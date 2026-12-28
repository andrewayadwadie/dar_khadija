import AxeBuilder from "@axe-core/playwright";
import {
  type APIRequestContext,
  devices,
  expect,
  type Locator,
  type Page,
  test,
} from "@playwright/test";
import type { components } from "../packages/api-client/src/schema";
import { addProductPicture, api, makeCategory, makeProduct, read } from "./support/catalog";
import { asOwner, saveStore, STORE } from "./support/contact";
import { putCode } from "./support/coupons";
import { CODE, newPhone, NEXT_CODE, registerCustomer } from "./support/customer";
import { dashboardUrl, signIn } from "./support/dashboard";
import { checkTrap } from "./support/keyboard";
import { fillBag, openShop, orderBag, type Piece, saveAddress } from "./support/orders";
import { deliverToTwo } from "./support/shipping";
import { inStore } from "./support/storefront";
import { replaceTurnstile } from "./support/turnstile";

const storefront = process.env.A11Y_STOREFRONT_URL ?? "http://localhost:3000";
const widths = [320, 390, 768, 1024, 1280, 1440];
const pathToProduct = "main a[href*='/p/']";
const categories: number[] = [];
const products: number[] = [];
const sizedName = { ar: "فستان كتان بمقاسين", en: "Linen dress in two sizes" };
let categorySlug = "";
/** Two dresses and one size of a third: what the bag and favourites checks of 009 start with. */
const pieces: { id: number; variantId: number }[] = [];

type Named = { id: number; nameAr: string; nameEn: string; isActive: boolean };
/** A product with every part the product page can show; the 007 checks open it. */
const full = {
  name: { ar: "فستان كتان بكل التفاصيل", en: "Linen dress with every detail" },
  slug: "",
  guide: 0,
  tag: 0,
  colors: [] as Named[],
};

test.use({ baseURL: dashboardUrl, reducedMotion: "reduce" });

/** The floating WhatsApp button only shows once the store has a number, and it must never cover what has the focus. */
async function showWhatsApp(page: Page) {
  const { contact, phones, socialLinks } = await read<components["schemas"]["AdminSettings"]>(
    page,
    "/settings",
  );
  if (phones.some((phone) => phone.isPrimaryWhatsApp)) return;
  const saved = await api(page, "PUT", "/settings/contact", {
    ...contact,
    phones: [
      ...phones,
      {
        id: null,
        labelAr: "الطلبات",
        labelEn: "Orders",
        number: "01012345678",
        isWhatsApp: true,
        isPrimaryWhatsApp: true,
      },
    ],
    socialLinks,
  });
  expect(saved.ok(), await saved.text()).toBe(true);
}

test.beforeAll(async ({ browser }) => {
  const page = await browser.newPage({ baseURL: dashboardUrl });
  try {
    await signIn(page);
    await showWhatsApp(page);
    const run = Date.now().toString(36);
    const parent = await makeCategory(
      page,
      "فساتين السهرة والمناسبات الخاصة",
      `Occasion dresses ${run}`,
      true,
    );
    categories.push(parent);
    categories.push(await makeCategory(page, "فساتين طويلة", `Long dresses ${run}`, false, parent));
    for (let index = 1; index <= 4; index++) {
      const id = await makeProduct(
        page,
        parent,
        { ar: `فستان سهرة من الساتان ${index}`, en: `Satin evening dress ${run} ${index}` },
        // Different prices, so that the filters have a price range.
        { stock: index, picture: true, publish: true, price: 900 + index * 100 },
      );
      products.push(id);
      expect(
        (await api(page, "PATCH", `/products/${id}/best-seller`, { isBestSeller: true })).ok(),
      ).toBe(true);
    }
    categorySlug = (
      await read<components["schemas"]["CategoryView"]>(page, `/categories/${parent}`)
    ).slug;

    // Two pictures give the card its dots; two sizes make quick add open the picker.
    const sized = await makeProduct(
      page,
      parent,
      { ar: sizedName.ar, en: `${sizedName.en} ${run}` },
      { stock: 0, picture: true },
    );
    products.push(sized);
    await addProductPicture(page, sized, [190, 150, 160]);
    const { rowVersion } = await read<components["schemas"]["ProductView"]>(
      page,
      `/products/${sized}`,
    );
    const sizes = await read<{ id: number; code: string; isActive: boolean }[]>(
      page,
      "/lookups/sizes",
    );
    const small = sizes.find((size) => size.code === "S" && size.isActive);
    const medium = sizes.find((size) => size.code === "M" && size.isActive);
    if (!small || !medium) throw new Error("The fixture needs the S and M sizes");
    const saved = await api(page, "PUT", `/products/${sized}/variants`, {
      rowVersion,
      colorIds: [],
      sizeIds: [small.id, medium.id],
      rows: [
        { colorId: null, sizeId: small.id, sku: null, stockQuantity: 3, isActive: true },
        { colorId: null, sizeId: medium.id, sku: null, stockQuantity: 2, isActive: true },
      ],
    });
    expect(saved.ok(), await saved.text()).toBe(true);
    const published = await api(page, "POST", `/products/${sized}/publish`);
    expect(published.ok(), await published.text()).toBe(true);

    await makeFullProduct(page, parent, run, [small.id, medium.id]);

    for (const id of [...products.slice(2, 4), sized]) {
      const { variants } = await read<components["schemas"]["ProductView"]>(
        page,
        `/products/${id}`,
      );
      const variant = variants.at(-1);
      if (!variant) throw new Error("The product has no variant");
      pieces.push({ id, variantId: variant.id });
    }
  } finally {
    await page.close();
  }
});

/** Two colours, two sizes (one sold out in the first colour), pictures, a video, a guide and a tag. */
async function makeFullProduct(page: Page, category: number, run: string, sizeIds: number[]) {
  const guide = await api(page, "POST", "/size-guides", {
    categoryId: category,
    productTypeId: null,
    titleAr: "مقاسات الفساتين",
    titleEn: "Dress sizes",
    columns: [
      { headerAr: "المقاس", headerEn: "Size" },
      { headerAr: "الصدر (سم)", headerEn: "Chest (cm)" },
      { headerAr: "الخصر (سم)", headerEn: "Waist (cm)" },
      { headerAr: "الطول (سم)", headerEn: "Length (cm)" },
    ],
    rows: [
      ["S", "88", "70", "140"],
      ["M", "92", "74", "141"],
    ],
    notesAr: "القياسات للجسم نفسه.",
    notesEn: "Body measurements.",
  });
  expect(guide.ok(), await guide.text()).toBe(true);
  full.guide = ((await guide.json()) as { id: number }).id;
  const tag = await api(page, "POST", "/lookups/tags", {
    nameAr: `فساتين كتان ${run}`,
    nameEn: `Linen dresses ${run}`,
    slug: null,
    isActive: true,
    hex: null,
    minAge: null,
    maxAge: null,
    code: null,
    group: null,
  });
  expect(tag.ok(), await tag.text()).toBe(true);
  full.tag = ((await tag.json()) as { id: number }).id;
  full.colors = (await read<Named[]>(page, "/lookups/colors"))
    .filter((color) => color.isActive)
    .slice(0, 2);
  expect(full.colors).toHaveLength(2);

  const id = await makeProduct(
    page,
    category,
    { ar: full.name.ar, en: `${full.name.en} ${run}` },
    {
      stock: 0,
      picture: true,
      compareAtPrice: 1600,
      details: {
        shortDescriptionAr: "كتان خفيف بقصة مريحة.",
        shortDescriptionEn: "Light linen with an easy cut.",
        careAr: "غسيل يدوي بماء بارد.",
        careEn: "Hand wash cold.",
        modelInfoAr: "طول العارضة ١٧٠ سم وترتدي مقاس S.",
        modelInfoEn: "The model is 170 cm tall and wears S.",
        videoUrl: "https://example.com/dress.mp4",
        tagIds: [full.tag],
      },
    },
  );
  products.push(id);
  await addProductPicture(page, id, [150, 120, 170]);
  await addProductPicture(page, id, [90, 110, 130]);
  const { rowVersion, slug } = await read<components["schemas"]["ProductView"]>(
    page,
    `/products/${id}`,
  );
  full.slug = slug;
  const saved = await api(page, "PUT", `/products/${id}/variants`, {
    rowVersion,
    colorIds: full.colors.map((color) => color.id),
    sizeIds,
    // S is sold out in the first colour and M is low; the second colour has both.
    rows: full.colors.flatMap((color, first) =>
      sizeIds.map((sizeId, size) => ({
        colorId: color.id,
        sizeId,
        sku: null,
        stockQuantity: first === 0 ? size * 3 : 8,
        isActive: true,
      })),
    ),
  });
  expect(saved.ok(), await saved.text()).toBe(true);
  const published = await api(page, "POST", `/products/${id}/publish`);
  expect(published.ok(), await published.text()).toBe(true);
}

test.afterAll(async ({ browser }) => {
  pieces.length = 0;
  if (!categories.length) return;
  const page = await browser.newPage({ baseURL: dashboardUrl });
  try {
    await signIn(page);
    for (const id of products.splice(0)) {
      const response = await api(page, "DELETE", `/products/${id}`);
      expect([204, 404]).toContain(response.status());
    }
    if (full.guide) await api(page, "DELETE", `/size-guides/${full.guide}`);
    if (full.tag) await api(page, "DELETE", `/lookups/tags/${full.tag}`);
    for (const id of categories.splice(0).reverse()) {
      const response = await api(page, "DELETE", `/categories/${id}`);
      expect([204, 404]).toContain(response.status());
    }
  } finally {
    await page.close();
  }
});

/** Where the focused control is, what limits its view, and what lies over it. */
const focusState = (page: Page) =>
  page.evaluate(() => {
    const element = document.activeElement as HTMLElement;
    const rect = element.getBoundingClientRect();
    const header = document.querySelector("[data-scroll]")?.firstElementChild;
    const row = element.closest("ul.overflow-x-auto")?.getBoundingClientRect();
    // The phone's sticky Add to bag takes the block end of the screen while it is open.
    const bar = document.querySelector("section.z-sticky:not([inert])");
    const barTop = bar?.getBoundingClientRect().height ? bar.getBoundingClientRect().top : null;
    const top = element.closest("[data-scroll]")
      ? 0
      : Math.max(0, header?.getBoundingClientRect().bottom ?? 0);
    const bottom = barTop === null || bar?.contains(element) ? innerHeight : barTop;
    // The product page's main picture can be taller than the room left; then it fills that room. And for a text of
    // several lines the browser scrolls to the caret, not to the whole box.
    const fits = rect.height <= bottom - top && !element.matches("textarea");
    // Nothing may lie over the middle of what is on screen, such as the WhatsApp button.
    const line = element.getClientRects()[0] ?? rect;
    const middle = document.elementFromPoint(
      (Math.max(line.left, 0) + Math.min(line.right, innerWidth)) / 2,
      (Math.max(line.top, top) + Math.min(line.bottom, bottom)) / 2,
    );
    return {
      product: element.matches("main a[href*='/p/']") ? element.getAttribute("href") : null,
      footer: Boolean(element.closest("footer")),
      label: element.getAttribute("aria-label") ?? element.textContent?.trim(),
      box: [rect.top, rect.bottom, rect.left, rect.right],
      row: row ? [row.left, row.right] : null,
      header: header?.getBoundingClientRect().bottom,
      bar: barTop,
      // A text field draws its ring on the frame around it, and a card that is one link on the card.
      outline: [
        element,
        element.parentElement,
        element.parentElement?.parentElement,
        element.closest(".has-focus-visible\\:outline-2"),
      ]
        .map((each) => (each ? getComputedStyle(each).outlineStyle : "none"))
        .find((style) => style !== "none"),
      covered:
        middle && !element.contains(middle) && !middle.contains(element)
          ? middle.outerHTML.slice(0, 120)
          : null,
      visible:
        (fits
          ? rect.top >= top - 1 && rect.bottom <= bottom + 1
          : rect.top < bottom && rect.bottom > top) &&
        rect.left >= Math.max(0, row?.left ?? 0) - 1 &&
        rect.right <= Math.min(innerWidth, row?.right ?? innerWidth) + 1,
    };
  });

/** `titleHasFocus`: a step of the sign-in puts the focus on its title, which is past the skip link. */
async function checkKeyboard(page: Page, productCount: number, titleHasFocus = false) {
  const skip = page.locator('a[href="#content"]');
  if (titleHasFocus) await skip.focus();
  else await page.keyboard.press("Tab");
  await expect(skip).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("main")).toBeFocused();
  await walkToFooter(page, productCount);
}

/** What has the focus is in sight, with nothing over it, and shows that it has it. */
async function checkStop(page: Page) {
  let focused = await focusState(page);
  // The sticky bar may open because of this very Tab; it then scrolls the focus clear.
  if (!focused.visible || focused.covered) {
    await page.waitForTimeout(500);
    focused = await focusState(page);
  }
  expect(focused.visible, `Focus obscured: ${JSON.stringify(focused)}`).toBe(true);
  expect(focused.covered, `Focus covered: ${JSON.stringify(focused)}`).toBeNull();
  expect(focused.outline, `No visible focus: ${JSON.stringify(focused)}`).toBeTruthy();
  return focused;
}

/** Every stop from here to the footer. */
async function walkToFooter(page: Page, productCount: number) {
  // Native focus scrolling must bring each control into view after skipping the header.
  const visited = new Set<string>();
  let reachedFooter = false;
  for (let index = 0; index < 250; index++) {
    await page.keyboard.press("Tab");
    const focused = await checkStop(page);
    if (focused.product) visited.add(focused.product);
    if (focused.footer) {
      reachedFooter = true;
      break;
    }
  }
  expect(reachedFooter).toBe(true);
  expect(visited.size).toBe(productCount);
}

const sizedCard = (page: Page, locale: "ar" | "en") =>
  page.getByRole("article").filter({
    has: page.getByRole("link", { name: new RegExp(`^${sizedName[locale]}`) }),
  });

/** The card's tab stops in order: the active dot, the heart, quick add, then the name. */
async function checkCard(page: Page, card: Locator) {
  const dot = card.locator("button[aria-current]");
  await dot.focus();
  const stops = [dot];
  for (const next of [
    card.getByRole("button", { name: /مفضلة|favourites/ }),
    card.getByRole("button", { name: /^(أضيفي إلى الحقيبة|Add to bag)$/ }),
    card.getByRole("heading").getByRole("link"),
  ]) {
    await page.keyboard.press("Tab");
    await expect(next).toBeFocused();
    stops.push(next);
  }
  for (const stop of stops.reverse().slice(1)) {
    await page.keyboard.press("Shift+Tab");
    await expect(stop).toBeFocused();
  }
}

/** Opens the picker from the keyboard, walks its focus both ways, then closes it with Escape. */
async function checkPicker(page: Page, card: Locator) {
  const trigger = card.getByRole("button", { name: /^(أضيفي إلى الحقيبة|Add to bag)$/ });
  await trigger.focus();
  await page.keyboard.press("Enter");
  const picker = page.getByRole("dialog", { name: /^(اختاري الخيارات|Choose options)$/ });
  await expect(picker.getByRole("radio").first()).toBeVisible();
  // The desktop popover sits by the card at its content's width, never across the page.
  if (!(await picker.evaluate((element) => element.matches("dialog"))))
    expect((await picker.boundingBox())?.width).toBeLessThanOrEqual(440);
  await expect(picker.locator(":focus").or(picker.and(page.locator(":focus")))).toHaveCount(1);
  for (const key of ["Tab", "Shift+Tab"])
    for (let index = 0; index < 6; index++) {
      await page.keyboard.press(key);
      // A native modal dialog may hand Tab to the browser's own controls, never to the page behind.
      const inside = await picker.evaluate(
        (dialog) =>
          dialog.contains(document.activeElement) ||
          (dialog.matches("dialog") && document.activeElement === document.body),
      );
      expect(inside, `${key} ${index + 1} left the picker`).toBe(true);
      const outline = await page.evaluate(() => {
        const element = document.activeElement;
        if (!element || element === document.body || element.matches("[role=dialog], dialog"))
          return null;
        return getComputedStyle(element).outlineStyle;
      });
      expect(outline, `${key} ${index + 1} has no visible focus`).not.toBe("none");
    }
  expect(
    (await new AxeBuilder({ page }).include("[role=dialog], dialog").analyze()).violations,
  ).toEqual([]);
  await page.keyboard.press("Escape");
  await expect(picker).toBeHidden();
  await expect(trigger).toBeFocused();
}

for (const [locale, colorScheme] of [
  ["ar", "light"],
  ["en", "light"],
  ["ar", "dark"],
  ["en", "dark"],
] as const) {
  test(`${locale} ${colorScheme}: home, listings, cards and navigation stay accessible`, async ({
    page,
  }) => {
    test.slow();
    await page.emulateMedia({ colorScheme });
    for (const width of widths) {
      await test.step(`at ${width}px`, async () => {
        await page.setViewportSize({ width, height: 844 });
        for (const path of [
          `/${locale}`,
          `/${locale}/best-sellers`,
          `/${locale}/c/${categorySlug}`,
          `/${locale}/new`,
        ]) {
          await inStore(page, `${storefront}${path}`, async () => {
            expect(await page.locator(pathToProduct).count()).toBeGreaterThanOrEqual(4);
          });
          await expect(page.locator("html")).toHaveAttribute("data-theme", colorScheme);
          const overflow = await page.evaluate(
            () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
          );
          expect(overflow, path).toBe(0);
          const count = await page
            .locator(pathToProduct)
            .evaluateAll((links) => new Set(links.map((link) => link.getAttribute("href"))).size);
          await checkKeyboard(page, count);
          await page.getByRole("contentinfo").scrollIntoViewIfNeeded();
          await expect(
            page.locator("[data-reveal]").filter({ has: page.getByRole("contentinfo") }),
          ).toHaveCSS("opacity", "1");
          expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
        }

        await test.step("card and quick-add popover", async () => {
          await page.goto(`${storefront}/${locale}/c/${categorySlug}`);
          await checkCard(page, sizedCard(page, locale));
          await checkPicker(page, sizedCard(page, locale));
        });

        await page.goto(`${storefront}/${locale}`);
        const mobile = page.getByRole("button", { name: /^(القائمة|Menu)$/ });
        if (width < 1280) {
          await mobile.focus();
          await page.keyboard.press("Enter");
          const drawer = page.getByRole("dialog");
          await expect(drawer).toBeVisible();
          await expect(drawer.getByRole("link", { name: /^(بحث|Search)$/ })).toHaveAttribute(
            "href",
            `/${locale}/search`,
          );
          await page.keyboard.press("Tab");
          await expect(drawer.locator(":focus")).toHaveCount(1);
          expect((await new AxeBuilder({ page }).include("dialog").analyze()).violations).toEqual(
            [],
          );
          await page.keyboard.press("Escape");
          await expect(mobile).toBeFocused();
        } else {
          const toggle = page
            .getByRole("banner")
            .getByRole("button", { name: /^أقسام |^Subcategories of / })
            .first();
          await toggle.focus();
          await page.keyboard.press("Enter");
          await expect(toggle).toHaveAttribute("aria-expanded", "true");
          expect(
            (await new AxeBuilder({ page }).include("[data-scroll]").analyze()).violations,
          ).toEqual([]);
          await page.keyboard.press("Escape");
          await expect(toggle).toBeFocused();
          await expect(toggle).toHaveAttribute("aria-expanded", "false");
        }
      });
    }
  });
}

for (const [locale, colorScheme] of [
  ["ar", "light"],
  ["en", "dark"],
] as const) {
  test(`${locale} ${colorScheme}: the quick-add sheet on a phone keeps focus and gives it back`, async ({
    browser,
  }) => {
    const context = await browser.newContext({
      ...devices["Pixel 7"],
      colorScheme,
      reducedMotion: "reduce",
    });
    try {
      const page = await context.newPage();
      for (const width of [320, 390]) {
        await page.setViewportSize({ width, height: 844 });
        await page.goto(`${storefront}/${locale}/c/${categorySlug}`);
        await expect(page.locator("html")).toHaveAttribute("data-theme", colorScheme);
        expect(
          await page.evaluate(
            () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
          ),
        ).toBe(0);
        await checkPicker(page, sizedCard(page, locale));
      }
    } finally {
      await context.close();
    }
  });
}

const productText = {
  ar: {
    openPicture: /^اعرضي الصورة كاملة/,
    soldOutSize: "S, نفدت الكمية",
    quantity: "الكمية",
    increase: "زيادة",
    decrease: "إنقاص",
    add: "أضيفي إلى الحقيبة",
    added: "أُضيفت إلى الحقيبة",
    bar: "إضافة سريعة إلى الحقيبة",
    guide: "دليل المقاسات",
    sizeFit: "المقاس والملاءمة",
    details: "التفاصيل",
    three: "٣",
  },
  en: {
    openPicture: /^Open full screen/,
    soldOutSize: "S, sold out",
    quantity: "Quantity",
    increase: "Increase",
    decrease: "Decrease",
    add: "Add to bag",
    added: "Added to your bag",
    bar: "Quick add to bag",
    guide: "Size guide",
    sizeFit: "Size & fit",
    details: "Details",
    three: "3",
  },
} as const;

const noSidewaysScroll = async (page: Page) =>
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    ),
  ).toBe(0);

/**
 * A shopper nobody knows yet: the bag's line limit would refuse the next width's add. Before opening a page,
 * because the answer to its first read of her lists sets the cookie again.
 */
async function startOver(page: Page) {
  await page.context().clearCookies({ name: "guest_id" });
  await page.evaluate(() => localStorage.clear());
}

/** Every part of the product page from the keyboard, with axe on each state (007, T055). */
async function checkProductPage(page: Page, locale: "ar" | "en", width: number) {
  const text = productText[locale];
  const main = page.getByRole("main");
  const colorName = (index: number) => full.colors[index]?.[locale === "ar" ? "nameAr" : "nameEn"];
  const axe = async (scope?: string) => {
    // Colours are measured once everything on screen has finished appearing. A part appears when a fifth of it is in
    // view, or when it fills a fifth of the screen (use-reveal.ts); one that only just looks in waits for its turn.
    await page.waitForFunction(() =>
      [...document.querySelectorAll("[data-reveal]")].every((element) => {
        const { top, bottom, height } = element.getBoundingClientRect();
        const seen = Math.min(bottom, innerHeight) - Math.max(top, 0);
        const isDue = seen > 0.2 * Math.min(height, innerHeight);
        return !isDue || getComputedStyle(element).opacity === "1";
      }),
    );
    const builder = new AxeBuilder({ page });
    if (scope) builder.include(scope);
    expect((await builder.analyze()).violations).toEqual([]);
  };
  await noSidewaysScroll(page);

  await test.step("gallery and full-screen viewer", async () => {
    const thumbs = page.locator("[data-gallery-thumbs] button");
    await expect(thumbs).toHaveCount(4);
    await thumbs.first().focus();
    await page.keyboard.press("ArrowDown");
    await expect(thumbs.nth(1)).toBeFocused();
    await expect(thumbs.nth(1)).toHaveAttribute("aria-current", "true");
    const opener = main.getByRole("button", { name: text.openPicture });
    await opener.focus();
    await page.keyboard.press("Enter");
    const viewer = page.locator(".yarl__root");
    await expect(viewer).toBeVisible();
    await checkTrap(page, viewer, 7);
    await axe(".yarl__root");
    await noSidewaysScroll(page);
    await page.keyboard.press("Escape");
    await expect(viewer).toBeHidden();
    await expect(opener).toBeFocused();
  });

  await test.step("size guide drawer", async () => {
    const opener = main.getByRole("button", { name: text.guide });
    await opener.focus();
    await page.keyboard.press("Enter");
    const drawer = page.getByRole("dialog", { name: text.guide });
    await expect(drawer.getByRole("table")).toBeVisible();
    await checkTrap(page, drawer, 4);
    await axe("dialog[open]");
    await noSidewaysScroll(page);
    await page.keyboard.press("Escape");
    await expect(drawer).toBeHidden();
    await expect(opener).toBeFocused();
  });

  await test.step("colour, size, quantity and Add", async () => {
    const first = main.getByRole("radio", { name: colorName(0) });
    await first.focus();
    await page.keyboard.press("Space");
    await expect(first).toBeChecked();
    // Hers to wait for (016), but Add leads past it.
    await expect(main.getByRole("radio", { name: text.soldOutSize })).toBeEnabled();
    const add = main.getByRole("button", { name: text.add }).first();
    // Without a size, Add moves focus to the sizes and says why.
    await add.focus();
    await page.keyboard.press("Enter");
    const medium = main.getByRole("radio", { name: "M", exact: true });
    await expect(medium).toBeFocused();
    await expect(main.locator("[data-asked] [role=alert]")).toBeVisible();
    await axe("main");
    await page.keyboard.press("Space");
    await expect(medium).toBeChecked();

    const stepper = main.getByRole("group", { name: text.quantity });
    const more = stepper.getByRole("button", { name: text.increase });
    await more.focus();
    await page.keyboard.press("Enter");
    await page.keyboard.press("Enter");
    await expect(stepper.locator("output")).toHaveText(text.three);
    // At the limit the button switches off under her finger; Shift+Tab still goes one step back.
    await expect(more).toBeDisabled();
    await page.keyboard.press("Shift+Tab");
    await expect(stepper.getByRole("button", { name: text.decrease })).toBeFocused();

    await add.focus();
    await page.keyboard.press("Enter");
    await expect(main.getByRole("status").filter({ hasText: text.added })).toHaveCount(1);
    await expect(add).toBeFocused();
  });

  await test.step("details", async () => {
    if (width >= 768) {
      const tab = main.getByRole("tab", { name: text.details });
      await tab.focus();
      await page.keyboard.press(locale === "ar" ? "ArrowLeft" : "ArrowRight");
      await expect(main.getByRole("tab", { name: text.sizeFit })).toBeFocused();
      await expect(main.getByRole("tabpanel", { name: text.sizeFit })).toBeVisible();
      await axe("main");
      await page.keyboard.press("Home");
      await expect(tab).toBeFocused();
    } else {
      for (const name of [text.details, text.sizeFit]) {
        const section = main.getByRole("button", { name, exact: true });
        await section.focus();
        await page.keyboard.press("Enter");
        await expect(section).toHaveAttribute("aria-expanded", "true");
      }
      await expect(main.getByRole("table")).toBeVisible();
    }
    await noSidewaysScroll(page);
  });

  await test.step("the whole page, with the sticky bar", async () => {
    // From the top again: the open details stay open and the bar opens on the way down.
    await page.evaluate(() => {
      (document.activeElement as HTMLElement | null)?.blur();
      scrollTo(0, 0);
      // Tab starts again at the skip link.
      document.body.tabIndex = -1;
      document.body.focus();
      document.body.removeAttribute("tabindex");
    });
    const count = await page
      .locator(pathToProduct)
      .evaluateAll((links) => new Set(links.map((link) => link.getAttribute("href"))).size);
    expect(count).toBeGreaterThanOrEqual(4);
    await checkKeyboard(page, count);
    const bar = page.locator(`section[aria-label="${text.bar}"]`);
    if (width < 768) {
      await expect(bar).toBeVisible();
      await expect(bar).not.toHaveAttribute("inert");
      const button = bar.getByRole("button", { name: text.add });
      await button.focus();
      await expect(button).toBeFocused();
      await expect(button).not.toHaveCSS("outline-style", "none");
    } else await expect(bar).toBeHidden();
    await page.getByRole("contentinfo").scrollIntoViewIfNeeded();
    await expect(
      page.locator("[data-reveal]").filter({ has: page.getByRole("contentinfo") }),
    ).toHaveCSS("opacity", "1");
    await axe();
  });
}

for (const [locale, colorScheme] of [
  ["ar", "light"],
  ["en", "light"],
  ["ar", "dark"],
  ["en", "dark"],
] as const) {
  test(`${locale} ${colorScheme}: the product page works from the keyboard at every width`, async ({
    page,
  }) => {
    test.slow();
    await page.emulateMedia({ colorScheme });
    await inStore(page, `${storefront}/${locale}/p/${full.slug}`, async () => {
      await expect(page.locator("[data-gallery-thumbs] button")).toHaveCount(4, { timeout: 2000 });
    });
    for (const width of widths)
      await test.step(`at ${width}px`, async () => {
        await page.setViewportSize({ width, height: 844 });
        await startOver(page);
        await page.goto(`${storefront}/${locale}/p/${full.slug}`);
        await expect(page.locator("html")).toHaveAttribute("data-theme", colorScheme);
        await checkProductPage(page, locale, width);
      });
  });
}

for (const [locale, colorScheme] of [
  ["ar", "light"],
  ["en", "dark"],
] as const) {
  test(`${locale} ${colorScheme}: the product page on a touch phone stays accessible`, async ({
    browser,
  }) => {
    test.slow();
    const context = await browser.newContext({
      ...devices["Pixel 7"],
      colorScheme,
      reducedMotion: "reduce",
    });
    try {
      const page = await context.newPage();
      await inStore(page, `${storefront}/${locale}/p/${full.slug}`, async () => {
        await expect(page.locator("[data-gallery-thumbs] button")).toHaveCount(4, {
          timeout: 2000,
        });
      });
      for (const width of [320, 390]) {
        await page.setViewportSize({ width, height: 844 });
        await startOver(page);
        await page.goto(`${storefront}/${locale}/p/${full.slug}`);
        await expect(page.locator("html")).toHaveAttribute("data-theme", colorScheme);
        await checkProductPage(page, locale, width);
      }
    } finally {
      await context.close();
    }
  });
}

const searchText = {
  ar: {
    overlay: "البحث في المتجر",
    pieces: "القطع",
    text: "فستان سهرة من الساتان",
    typo: "الساطان",
    didYouMean: "هل تقصدين",
    unknown: "كرسي خشب",
    none: "مفيش قطع باسم «كرسي خشب»",
    filter: /^تصفية/,
    drawer: "تصفية القطع",
    size: "المقاس",
    show: /^عرض/,
    applied: "الاختيارات الحالية",
    remove: "إزالة M",
  },
  en: {
    overlay: "Search the shop",
    pieces: "Pieces",
    text: "satin evening dress",
    typo: "satim",
    didYouMean: "Did you mean",
    unknown: "wooden chair",
    none: "No pieces called “wooden chair”",
    filter: /^Filter/,
    drawer: "Filter the pieces",
    size: "Size",
    show: /^Show/,
    applied: "Current choices",
    remove: "Remove M",
  },
} as const;

/** Colours are measured once nothing is fading any more; a placeholder's shimmer never ends. */
const violations = async (page: Page, scope?: string) => {
  await page.waitForFunction(() =>
    document
      .getAnimations()
      .every(
        (each) =>
          each.effect?.getComputedTiming().endTime === Infinity || each.playState !== "running",
      ),
  );
  // What is in Cloudflare's box is not ours; its place on the page is.
  const builder = new AxeBuilder({ page }).exclude("#captcha");
  if (scope) builder.include(scope);
  return (await builder.analyze()).violations;
};

/** Every state of the overlay from the keyboard: before she types, results, a typo and nothing found. */
async function checkSearchOverlay(page: Page, locale: "ar" | "en") {
  const text = searchText[locale];
  const overlay = page.getByRole("dialog", { name: text.overlay });
  const field = overlay.getByRole("combobox");
  const options = overlay.getByRole("option");
  const pieces = overlay.getByRole("group", { name: text.pieces }).getByRole("option");

  // The header's code has to be there before it can hear the key.
  await expect(async () => {
    await page.keyboard.press("/");
    await expect(field).toBeFocused({ timeout: 1000 });
  }).toPass();
  await expect(options.first()).toBeVisible();
  await expect(overlay).toHaveCSS("opacity", "1");
  expect(await violations(page, "dialog[open]")).toEqual([]);
  await noSidewaysScroll(page);

  await page.keyboard.type(text.text);
  await expect(pieces.first()).toBeVisible();
  await page.keyboard.press("ArrowDown");
  await expect(pieces.first()).toHaveAttribute("aria-selected", "true");
  await expect(pieces.first()).not.toHaveCSS("outline-style", "none");
  await expect(field).toBeFocused();
  const row = await pieces.first().getAttribute("id");
  await expect(field).toHaveAttribute("aria-activedescendant", row ?? "");
  // Every row comes into view as the arrows reach it.
  for (let index = 1, count = await options.count(); index < count; index++) {
    await page.keyboard.press("ArrowDown");
    await expect(options.nth(index)).toHaveAttribute("aria-selected", "true");
    await expect(options.nth(index)).toBeInViewport({ ratio: 0.9 });
  }
  expect(await violations(page, "dialog[open]")).toEqual([]);
  await checkTrap(page, overlay, 4);
  await noSidewaysScroll(page);

  await field.focus();
  await page.keyboard.press("ControlOrMeta+A");
  await page.keyboard.type(text.typo);
  await expect(overlay.getByText(text.didYouMean)).toBeVisible();
  expect(await violations(page, "dialog[open]")).toEqual([]);
  // The close button, then the word she meant.
  await page.keyboard.press("Tab");
  await page.keyboard.press("Tab");
  await expect(overlay.locator("p button")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(field).toBeFocused();
  await expect(overlay.getByText(text.didYouMean)).toBeHidden();

  await page.keyboard.press("ControlOrMeta+A");
  await page.keyboard.type(text.unknown);
  await expect(overlay.getByText(text.none).first()).toBeVisible();
  await expect(overlay.getByRole("status")).toHaveText(text.none);
  expect(await violations(page, "dialog[open]")).toEqual([]);
  await page.keyboard.press("Escape");
  await expect(overlay).toBeHidden();
}

/** Opens the drawer, chooses a size, applies it and takes it off again, all from the keyboard. */
async function checkFilterDrawer(page: Page, locale: "ar" | "en") {
  const text = searchText[locale];
  const opener = page.getByRole("main").getByRole("button", { name: text.filter });
  const drawer = page.getByRole("dialog", { name: text.drawer });
  await opener.focus();
  await page.keyboard.press("Enter");
  await expect(drawer.getByRole("slider")).toHaveCount(2);
  await checkTrap(page, drawer, 8);

  // Every group open, so that every kind of option is checked.
  const groups = drawer.locator("h2 > button[aria-expanded=false]");
  for (let left = await groups.count(); left > 0; left--) {
    await groups.first().focus();
    await page.keyboard.press("Enter");
    await expect(groups).toHaveCount(left - 1);
  }
  const medium = drawer.getByRole("button", { name: /^M/ });
  await medium.focus();
  const counted = page.waitForResponse((response) => response.url().includes("/search/facets"));
  await page.keyboard.press("Space");
  await expect(medium).toHaveAttribute("aria-pressed", "true");
  const show = drawer.getByRole("button", { name: text.show });
  // Until the new count is there, the old one is dimmed.
  await counted;
  await expect(show.locator("span").first()).toHaveCSS("opacity", "1");
  expect(await violations(page, "dialog[open]")).toEqual([]);
  await noSidewaysScroll(page);

  await show.focus();
  await page.keyboard.press("Enter");
  await expect(drawer).toBeHidden();
  await expect(opener).toBeFocused();
  const chip = page
    .getByRole("list", { name: text.applied })
    .getByRole("button", { name: text.remove });
  await expect(chip).toBeVisible();
  await expect(page.locator("[data-results-pending]")).toHaveCount(0);
  await noSidewaysScroll(page);
  expect(await violations(page, "main")).toEqual([]);
  await chip.focus();
  await page.keyboard.press("Enter");
  await expect(chip).toBeHidden();
  // The chip is gone, so the focus goes to the button that opens the filters.
  await expect(opener).toBeFocused();
}

for (const [locale, colorScheme] of [
  ["ar", "light"],
  ["en", "light"],
  ["ar", "dark"],
  ["en", "dark"],
] as const) {
  test(`${locale} ${colorScheme}: search, its results and the filters work from the keyboard at every width`, async ({
    page,
  }) => {
    test.slow();
    await page.emulateMedia({ colorScheme });
    const text = searchText[locale];
    const results = `${storefront}/${locale}/search?${new URLSearchParams({ q: text.text })}`;
    await inStore(page, results, async () => {
      expect(await page.locator(pathToProduct).count()).toBeGreaterThanOrEqual(4);
    });
    for (const width of widths)
      await test.step(`at ${width}px`, async () => {
        await page.setViewportSize({ width, height: 844 });
        await test.step("the results page", async () => {
          await page.goto(results);
          await expect(page.locator("html")).toHaveAttribute("data-theme", colorScheme);
          await noSidewaysScroll(page);
          const count = await page
            .locator(pathToProduct)
            .evaluateAll((links) => new Set(links.map((link) => link.getAttribute("href"))).size);
          expect(count).toBeGreaterThanOrEqual(4);
          await checkKeyboard(page, count);
          await page.getByRole("contentinfo").scrollIntoViewIfNeeded();
          await expect(
            page.locator("[data-reveal]").filter({ has: page.getByRole("contentinfo") }),
          ).toHaveCSS("opacity", "1");
          expect(await violations(page)).toEqual([]);
        });
        await test.step("the overlay", async () => {
          await page.goto(`${storefront}/${locale}`);
          await checkSearchOverlay(page, locale);
        });
        await test.step("the filter drawer", async () => {
          await page.goto(`${storefront}/${locale}/c/${categorySlug}`);
          await checkFilterDrawer(page, locale);
        });
      });
    await test.step("nothing found", async () => {
      await page.goto(`${storefront}/${locale}/search?${new URLSearchParams({ q: text.unknown })}`);
      await expect(page.getByRole("heading", { name: text.none })).toBeVisible();
      expect(await violations(page)).toEqual([]);
    });
  });
}

const bagText = {
  ar: {
    icon: /^الحقيبة/,
    bag: "حقيبتكِ",
    increase: "زيادة",
    remove: /^إزالة/,
    view: "عرض الحقيبة",
    empty: "حقيبتكِ فارغة",
    favourites: "مفضلتكِ",
    heart: /مفضلة/,
    move: "انقلي إلى الحقيبة",
    choose: "أضيفي",
    noFavourites: "مفضلتكِ فارغة",
    browse: "تصفّحي الجديد",
    one: "١",
    two: "٢",
  },
  en: {
    icon: /^Bag/,
    bag: "Your bag",
    increase: "Increase",
    remove: /^Remove/,
    view: "View bag",
    empty: "Your bag is empty",
    favourites: "Your favourites",
    heart: /favourites/,
    move: "Move to bag",
    choose: "Add",
    noFavourites: "Your favourites are empty",
    browse: "See what's new",
    one: "1",
    two: "2",
  },
} as const;

/** Somebody new, with one of each piece in the bag and the same three as favourites. */
async function fillLists(page: Page) {
  await page.context().clearCookies({ name: "guest_id" });
  for (const { id, variantId } of pieces) {
    const added = await page.request.post(`${storefront}/api/v1/cart/items`, {
      data: { variantId, quantity: 1 },
    });
    expect(added.ok(), await added.text()).toBe(true);
    const saved = await page.request.put(`${storefront}/api/v1/favorites/${id}`);
    expect(saved.ok(), await saved.text()).toBe(true);
  }
}

/** The bag's lines from the keyboard: one more, then remove. The focus is never lost. */
async function checkLines(page: Page, bag: Locator, locale: "ar" | "en") {
  const text = bagText[locale];
  const lines = bag.locator("[data-line]");
  const line = lines.nth(1);
  await expect(line.getByRole("status")).toHaveText(text.one);
  await line.getByRole("button", { name: text.increase }).focus();
  await page.keyboard.press("Enter");
  await expect(line.getByRole("status")).toHaveText(text.two);
  await expect(line.getByRole("button", { name: text.increase })).toBeFocused();

  const next = await lines.nth(2).getAttribute("data-line");
  await line.getByRole("button", { name: text.remove }).focus();
  await page.keyboard.press("Enter");
  await expect(lines).toHaveCount(2);
  const following = bag.locator(`[data-line="${next}"]`);
  await expect(following).toBeFocused();
  await expect(following).not.toHaveCSS("outline-style", "none");
}

async function checkBagDrawer(page: Page, locale: "ar" | "en") {
  const text = bagText[locale];
  const icon = page.getByRole("banner").getByRole("link", { name: text.icon });
  const drawer = page.getByRole("dialog", { name: text.bag });
  // Until the header's code is there, the icon is a link to the bag's page.
  await expect(icon).toHaveAccessibleName(/[3٣]/);
  await icon.focus();
  await page.keyboard.press("Enter");
  await expect(drawer.locator("[data-line]")).toHaveCount(3);
  expect(await violations(page, "dialog[open]")).toEqual([]);
  await noSidewaysScroll(page);
  await checkTrap(page, drawer, 12);
  await checkLines(page, drawer, locale);
  await page.keyboard.press("Escape");
  await expect(drawer).toBeHidden();
  await expect(icon).toBeFocused();

  await page.keyboard.press("Enter");
  await expect(drawer.locator("[data-line]")).toHaveCount(2);
  await drawer.getByRole("link", { name: text.view }).focus();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(`${storefront}/${locale}/cart`);
  await expect(drawer).toBeHidden();
}

/** Every notice at once. Real ones are in storefront-bag; here only how they look and read is checked. */
async function withNotices(page: Page) {
  await page.route(/\/api\/v1\/cart\?lang=/, async (route) => {
    const answer = await route.fetch();
    const cart = (await answer.json()) as components["schemas"]["CartView"];
    const [changed, soldOut, gone] = cart.lines;
    if (!changed || !soldOut || !gone) throw new Error("The bag has fewer than three lines");
    Object.assign(changed, {
      previousUnitPrice: changed.unitPrice + 100,
      previousQuantity: 4,
      warnings: ["PRICE_CHANGED", "QUANTITY_REDUCED"],
    });
    Object.assign(soldOut, { available: false, warnings: ["OUT_OF_STOCK"] });
    Object.assign(gone, { available: false, warnings: ["UNAVAILABLE"] });
    await route.fulfill({ response: answer, json: cart });
  });
}

/** The whole page: every control in reach, nothing sideways, axe on all of it. */
async function checkWholePage(page: Page, productCount: number, titleHasFocus = false) {
  await noSidewaysScroll(page);
  await checkKeyboard(page, productCount, titleHasFocus);
  await page.getByRole("contentinfo").scrollIntoViewIfNeeded();
  await expect(
    page.locator("[data-reveal]").filter({ has: page.getByRole("contentinfo") }),
  ).toHaveCSS("opacity", "1");
  expect(await violations(page)).toEqual([]);
}

async function checkFavourites(page: Page, locale: "ar" | "en") {
  const text = bagText[locale];
  const cards = page.getByRole("list", { name: text.favourites }).getByRole("article");
  await expect(cards).toHaveCount(3);
  await checkWholePage(page, 3);

  // The newest is the one with sizes: moving it opens the picker, which hands the focus to the next card.
  await cards.first().getByRole("button", { name: text.move }).focus();
  await page.keyboard.press("Enter");
  const picker = page.getByRole("dialog");
  await picker.getByRole("radio").last().focus();
  await page.keyboard.press("Space");
  await picker.getByRole("button", { name: text.choose, exact: true }).focus();
  await page.keyboard.press("Enter");
  await expect(cards).toHaveCount(2);
  await expect(cards.first().getByRole("heading").getByRole("link")).toBeFocused();

  for (const left of [1, 0]) {
    await cards.first().getByRole("button", { name: text.heart }).focus();
    await page.keyboard.press("Enter");
    await expect(cards).toHaveCount(left);
    if (left) await expect(cards.first().getByRole("heading").getByRole("link")).toBeFocused();
  }
  await expect(page.getByRole("heading", { name: text.noFavourites })).toBeVisible();
  await expect(page.getByRole("main").getByRole("link", { name: text.browse })).toBeFocused();
  expect(await violations(page, "main")).toEqual([]);
}

for (const [locale, colorScheme] of [
  ["ar", "light"],
  ["en", "light"],
  ["ar", "dark"],
  ["en", "dark"],
] as const) {
  test(`${locale} ${colorScheme}: the bag and favourites work from the keyboard at every width`, async ({
    page,
  }) => {
    test.slow();
    await page.emulateMedia({ colorScheme });
    const text = bagText[locale];
    const lines = page.getByRole("main").locator("[data-line]");
    for (const width of widths)
      await test.step(`at ${width}px`, async () => {
        await page.setViewportSize({ width, height: 844 });
        await fillLists(page);
        await test.step("the drawer", async () => {
          await page.goto(`${storefront}/${locale}`);
          await expect(page.locator("html")).toHaveAttribute("data-theme", colorScheme);
          await checkBagDrawer(page, locale);
        });
        await test.step("the bag's page", async () => {
          await fillLists(page);
          await page.goto(`${storefront}/${locale}/cart`);
          await expect(lines).toHaveCount(3);
          await checkWholePage(page, 3);
          await checkLines(page, page.getByRole("main"), locale);
          for (const left of [1, 0]) {
            await lines.first().getByRole("button", { name: text.remove }).focus();
            await page.keyboard.press("Enter");
            await expect(lines).toHaveCount(left);
          }
          await expect(page.getByRole("heading", { name: text.empty })).toBeVisible();
          await expect(
            page.getByRole("main").getByRole("link", { name: text.browse }),
          ).toBeFocused();
          expect(await violations(page, "main")).toEqual([]);
        });
        await test.step("favourites", async () => {
          await page.goto(`${storefront}/${locale}/favorites`);
          await checkFavourites(page, locale);
        });
      });
    await test.step("notices", async () => {
      await fillLists(page);
      await withNotices(page);
      for (const width of [320, 1280]) {
        await page.setViewportSize({ width, height: 844 });
        await page.goto(`${storefront}/${locale}/cart`);
        await expect(lines.locator(".text-warning p")).toHaveCount(4);
        await noSidewaysScroll(page);
        expect(await violations(page, "main")).toEqual([]);
      }
    });
  });
}

const loginText = {
  ar: {
    title: "تسجيل الدخول",
    phone: "رقم الموبايل",
    phoneError: "اكتبي رقم موبايل مصري صحيح",
    codeTitle: "اكتبي رمز التحقق",
    code: "رمز التحقق",
    wrong: "الرمز غير صحيح",
    missing: /^لم يصلكِ الرمز/,
    expired: "انتهت صلاحية الرمز",
    again: "أرسلي رمزاً جديداً",
    profileTitle: "أكملي بياناتكِ",
    name: "الاسم الكامل",
    nameError: "اكتبي اسمكِ، من حرفين إلى ١٠٠ حرف",
    day: "اليوم",
    month: "الشهر",
    year: "السنة",
    female: "أنثى",
    agreement: /^أوافق على/,
    agreementError: "يلزم أن توافقي قبل إنشاء الحساب",
    submit: "أنشئي حسابكِ",
    privacy: "سياسة الخصوصية",
  },
  en: {
    title: "Sign in",
    phone: "Mobile number",
    phoneError: "Enter a valid Egyptian mobile number",
    codeTitle: "Enter the code",
    code: "Verification code",
    wrong: "The code is wrong",
    missing: /^Didn’t get the code/,
    expired: "The code has expired",
    again: "Send a new code",
    profileTitle: "Complete your profile",
    name: "Full name",
    nameError: "Enter your name, 2 to 100 characters",
    day: "Day",
    month: "Month",
    year: "Year",
    female: "Female",
    agreement: /^I agree to/,
    agreementError: "You need to agree before you create the account",
    submit: "Create account",
    privacy: "Privacy policy",
  },
} as const;

/** While neither page of the shop is published, registering has no agreement to tick. */
async function publishPrivacy(page: Page) {
  const path = "/pages/privacy";
  type Details = components["schemas"]["PageDetails"];
  const { draft, publishedAt, version } = await read<Details>(page, path);
  if (publishedAt) return;
  const saved = await api(page, "PUT", `${path}/draft`, {
    ...draft,
    titleAr: "سياسة الخصوصية",
    titleEn: "Privacy policy",
    bodyHtmlAr: "<p>نحفظ بياناتكِ لتنفيذ طلباتكِ فقط.</p>",
    bodyHtmlEn: "<p>We keep your details only to carry out your orders.</p>",
    version,
  });
  expect(saved.ok(), await saved.text()).toBe(true);
  const published = await api(page, "POST", `${path}/publish`, {
    version: (await read<Details>(page, path)).version,
  });
  expect(published.ok(), await published.text()).toBe(true);
}

/** All of the sign-in from the keyboard, with every way a step can look (010, T048). */
async function checkLogin(page: Page, locale: "ar" | "en") {
  const text = loginText[locale];
  const main = page.getByRole("main");
  const field = (name: string) => page.getByRole("textbox", { name });
  const isAt = (title: string) =>
    expect(page.getByRole("heading", { level: 1, name: title })).toBeFocused();
  /** What the step keeps for a reload, with other times. */
  const reloadWith = async (times: { resendAt?: number; expiresAt?: number }) => {
    await page.evaluate((times) => {
      const kept = JSON.parse(sessionStorage.getItem("dk-sign-in") ?? "null") as object;
      sessionStorage.setItem("dk-sign-in", JSON.stringify({ ...kept, ...times }));
    }, times);
    await page.reload();
    await isAt(text.codeTitle);
  };

  await test.step("the phone", async () => {
    await page.goto(`${storefront}/${locale}/login`);
    await isAt(text.title);
    await checkWholePage(page, 0, true);
    await field(text.phone).focus();
    await page.keyboard.press("Enter");
    await expect(field(text.phone)).toHaveAccessibleDescription(text.phoneError);
    await expect(field(text.phone)).toBeFocused();
    expect(await violations(page, "main")).toEqual([]);
    await page.keyboard.type(newPhone());
    await page.keyboard.press("Enter");
    await isAt(text.codeTitle);
  });

  await test.step("the code", async () => {
    await checkWholePage(page, 0, true);
    await field(text.code).focus();
    await page.keyboard.type("000001");
    await expect(main.getByRole("alert").filter({ hasText: text.wrong })).toBeVisible();
    await expect(field(text.code)).toBeFocused();
    expect(await violations(page, "main")).toEqual([]);

    const now = Date.now();
    await reloadWith({ resendAt: now });
    await expect(main.getByText(text.missing)).toBeVisible();
    await expect(main.getByRole("button", { name: text.again })).toBeVisible();
    await noSidewaysScroll(page);
    expect(await violations(page, "main")).toEqual([]);

    await reloadWith({ expiresAt: now });
    await expect(main.getByText(text.expired)).toBeVisible();
    await expect(field(text.code)).toBeDisabled();
    expect(await violations(page, "main")).toEqual([]);

    await reloadWith({ expiresAt: now + 60_000 });
    await field(text.code).focus();
    await page.keyboard.type(CODE);
    await isAt(text.profileTitle);
  });

  await test.step("her details", async () => {
    await checkWholePage(page, 0, true);
    const submit = main.getByRole("button", { name: text.submit });
    const agreement = main.getByRole("checkbox", { name: text.agreement });
    await submit.focus();
    await page.keyboard.press("Enter");
    await expect(field(text.name)).toBeFocused();
    await expect(field(text.name)).toHaveAccessibleDescription(text.nameError);
    await expect(agreement).toHaveAccessibleDescription(text.agreementError);
    await noSidewaysScroll(page);
    expect(await violations(page, "main")).toEqual([]);

    await page.keyboard.type("Mariam Ahmed");
    // The system draws an open list, so choosing in it is not ours to check.
    for (const [name, index] of [
      [text.day, 14],
      [text.month, 2],
      [text.year, 26],
    ] as const)
      await main.getByRole("combobox", { name }).selectOption({ index });
    await main.getByRole("radio", { name: text.female, exact: true }).focus();
    await page.keyboard.press("Space");
    await agreement.focus();
    await page.keyboard.press("Space");
    await submit.focus();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(`${storefront}/${locale}`);
  });
}

const accountText = {
  ar: {
    name: "الاسم الكامل",
    nameError: "اكتبي اسمكِ، من حرفين إلى ١٠٠ حرف",
    phone: "رقم الموبايل",
    change: "غيّري الرقم",
    newPhone: "رقم الموبايل الجديد",
    phoneError: "اكتبي رقم موبايل مصري صحيح",
    code: "رمز التحقق",
    cancel: "إلغاء",
    deletion: "حذف الحساب",
    start: "احذفي الحساب",
    final: "الحذف نهائي",
    send: "أرسلي رمز التأكيد",
    confirm: "احذفي حسابي نهائياً",
    orders: "لا توجد طلبات بعد",
    noFavourites: "مفضلتكِ فارغة",
    noAddresses: "لا توجد عناوين محفوظة",
    add: "أضيفي عنواناً",
    form: "عنوان جديد",
    governorate: "المحافظة",
    governorateError: "اختاري المحافظة",
    save: "احفظي العنوان",
    notDeliverable: /^لا نوصّل إلى/,
    erase: "احذفي المنزل",
    erasing: "حذف العنوان",
    eraseNow: "احذفي العنوان",
    makeDefault: "اجعليه الأساسي: المنزل",
  },
  en: {
    name: "Full name",
    nameError: "Enter your name, 2 to 100 characters",
    phone: "Mobile number",
    change: "Change number",
    newPhone: "New mobile number",
    phoneError: "Enter a valid Egyptian mobile number",
    code: "Verification code",
    cancel: "Cancel",
    deletion: "Delete account",
    start: "Delete account",
    final: "This is final",
    send: "Send the code",
    confirm: "Delete my account for good",
    orders: "No orders yet",
    noFavourites: "Your favourites are empty",
    noAddresses: "No saved addresses",
    add: "Add address",
    form: "New address",
    governorate: "Governorate",
    governorateError: "Choose the governorate",
    save: "Save address",
    notDeliverable: /^We don’t deliver to/,
    erase: "Delete المنزل",
    erasing: "Delete address",
    eraseNow: "Delete address",
    makeDefault: "Make default: المنزل",
  },
} as const;

const inMain = (page: Page, locale: "ar" | "en") => {
  const main = page.getByRole("main");
  const text = accountText[locale];
  return {
    main,
    text,
    field: (name: string) => main.getByRole("textbox", { name, exact: true }),
    heading: (name: string) => main.getByRole("heading", { level: 2, name, exact: true }),
    async press(name: string) {
      await main.getByRole("button", { name, exact: true }).focus();
      await page.keyboard.press("Enter");
    },
  };
};

/** Her details, a new number and the way to delete the account, each part from the keyboard. */
async function checkProfile(page: Page, locale: "ar" | "en") {
  const { main, text, field, heading, press } = inMain(page, locale);
  await page.goto(`${storefront}/${locale}/account`);
  await expect(field(text.name)).toHaveValue("مريم أحمد");
  await checkWholePage(page, 0);

  await field(text.name).fill("");
  await page.keyboard.press("Enter");
  await expect(field(text.name)).toHaveAccessibleDescription(text.nameError);
  await expect(field(text.name)).toBeFocused();
  expect(await violations(page, "main")).toEqual([]);

  await press(text.change);
  await expect(heading(text.phone)).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(field(text.newPhone)).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(field(text.newPhone)).toHaveAccessibleDescription(text.phoneError);
  await noSidewaysScroll(page);
  expect(await violations(page, "main")).toEqual([]);
  await page.keyboard.type(newPhone());
  await page.keyboard.press("Enter");
  await expect(field(text.code)).toBeVisible();
  await expect(heading(text.phone)).toBeFocused();
  await noSidewaysScroll(page);
  expect(await violations(page, "main")).toEqual([]);
  await press(text.change);
  await press(text.cancel);
  await expect(heading(text.phone)).toBeFocused();

  await press(text.start);
  await expect(heading(text.deletion)).toBeFocused();
  await expect(main.getByRole("alert").filter({ hasText: text.final })).toBeVisible();
  await noSidewaysScroll(page);
  expect(await violations(page, "main")).toEqual([]);
  await press(text.cancel);
  await expect(heading(text.deletion)).toBeFocused();
}

/** Two addresses, of which one is where the shop no longer delivers, the form and the question before deleting. */
async function checkAddresses(page: Page, locale: "ar" | "en") {
  const { main, text, heading, press } = inMain(page, locale);
  await page.goto(`${storefront}/${locale}/account/addresses`);
  await expect(main.getByText(text.notDeliverable)).toBeVisible();
  await checkWholePage(page, 0);

  await press(text.add);
  await expect(heading(text.form)).toBeFocused();
  await walkToFooter(page, 0);
  await press(text.save);
  const governorate = main.getByRole("combobox", { name: text.governorate });
  await expect(governorate).toBeFocused();
  await expect(governorate).toHaveAccessibleDescription(text.governorateError);
  await noSidewaysScroll(page);
  expect(await violations(page, "main")).toEqual([]);
  await press(text.cancel);
  await expect(main.getByRole("button", { name: text.add })).toBeFocused();

  await press(text.erase);
  const dialog = page.getByRole("dialog", { name: text.erasing });
  await expect(dialog).toBeVisible();
  expect(await violations(page, "dialog[open]")).toEqual([]);
  await checkTrap(page, dialog, 4);
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(main.getByRole("button", { name: text.erase })).toBeFocused();
}

/** What is left once she has emptied everything, and the last step of deleting the account. */
async function checkEmptyAccount(page: Page, locale: "ar" | "en") {
  const { main, text, field, heading, press } = inMain(page, locale);
  const show = async (path: string, title: string) => {
    await page.goto(`${storefront}/${locale}/account${path}`);
    await expect(main.getByRole("heading", { name: title })).toBeVisible();
    await noSidewaysScroll(page);
    expect(await violations(page, "main")).toEqual([]);
  };
  await page.goto(`${storefront}/${locale}/account/addresses`);
  // Removing the default leaves the focus on the address that is now the default.
  await press(text.makeDefault);
  await expect(heading("المنزل")).toBeFocused();
  await press(text.erase);
  await page.getByRole("dialog").getByRole("button", { name: text.eraseNow }).focus();
  await page.keyboard.press("Enter");
  await expect(heading("العمل")).toBeFocused();
  for (const { id } of (await (
    await page.request.get(`${storefront}/api/v1/me/addresses?lang=${locale}`)
  ).json()) as components["schemas"]["AddressView"][])
    expect((await page.request.delete(`${storefront}/api/v1/me/addresses/${id}`)).ok()).toBe(true);
  for (const { id } of pieces)
    expect((await page.request.delete(`${storefront}/api/v1/favorites/${id}`)).ok()).toBe(true);

  for (const width of [320, 1280]) {
    await page.setViewportSize({ width, height: 844 });
    await show("/addresses", text.noAddresses);
    await show("/favorites", text.noFavourites);
  }

  await page.setViewportSize({ width: 320, height: 844 });
  await page.goto(`${storefront}/${locale}/account`);
  await press(text.start);
  await expect(async () => {
    if (!(await field(text.code).isVisible())) await press(text.send);
    await expect(field(text.code)).toBeVisible({ timeout: 2000 });
  }).toPass(NEXT_CODE);
  await expect(heading(text.deletion)).toBeFocused();
  await noSidewaysScroll(page);
  expect(await violations(page, "main")).toEqual([]);
  await field(text.code).focus();
  await page.keyboard.type(CODE);
  await press(text.confirm);
  await expect(page).toHaveURL(`${storefront}/${locale}`);
}

test.describe("signing in and her account", () => {
  let shop: Awaited<ReturnType<typeof deliverToTwo>>;

  test.beforeAll(async ({ browser }) => {
    const page = await browser.newPage({ baseURL: dashboardUrl });
    await signIn(page);
    await publishPrivacy(page);
    await page.close();
    shop = await deliverToTwo(browser);
  });

  test.afterAll(() => shop.restore());

  for (const [locale, colorScheme] of [
    ["ar", "light"],
    ["en", "light"],
    ["ar", "dark"],
    ["en", "dark"],
  ] as const) {
    test(`${locale} ${colorScheme}: every step of the sign-in works from the keyboard at every width`, async ({
      page,
    }) => {
      test.setTimeout(180_000);
      await page.emulateMedia({ colorScheme });
      await inStore(page, `${storefront}/${locale}/login`, async () => {
        await expect(
          page.getByRole("contentinfo").getByRole("link", { name: loginText[locale].privacy }),
        ).toHaveCount(1, { timeout: 2000 });
      });
      await expect(page.locator("html")).toHaveAttribute("data-theme", colorScheme);
      for (const width of widths)
        await test.step(`at ${width}px`, async () => {
          await page.setViewportSize({ width, height: 844 });
          await checkLogin(page, locale);
          await page.context().clearCookies();
        });
    });

    test(`${locale} ${colorScheme}: her account works from the keyboard at every width`, async ({
      page,
    }) => {
      test.setTimeout(240_000);
      await page.emulateMedia({ colorScheme });
      await registerCustomer(page.context(), newPhone(), "مريم أحمد");
      for (const { id } of pieces)
        expect((await page.request.put(`${storefront}/api/v1/favorites/${id}`)).ok()).toBe(true);
      const governorates = (await (
        await page.request.get(`${storefront}/api/v1/governorates?lang=${locale}`)
      ).json()) as { id: number }[];
      // The default comes first, so the other one is where the shop stops delivering.
      for (const [index, label] of ["العمل", "المنزل"].entries()) {
        const saved = await page.request.post(`${storefront}/api/v1/me/addresses`, {
          data: {
            governorateId: governorates.at(-1 - index)?.id,
            city: "مدينة نصر",
            street: "شارع الطيران",
            building: "12",
            label,
            extraPhone: "01198765432",
          },
        });
        expect(saved.ok(), await saved.text()).toBe(true);
      }
      await shop.stopCairo();
      try {
        for (const width of widths)
          await test.step(`at ${width}px`, async () => {
            await page.setViewportSize({ width, height: 844 });
            await test.step("her details", () => checkProfile(page, locale));
            await test.step("orders", async () => {
              await page.goto(`${storefront}/${locale}/account/orders`);
              await expect(page.getByText(accountText[locale].orders)).toBeVisible();
              await checkWholePage(page, 0);
            });
            await test.step("favourites", async () => {
              await page.goto(`${storefront}/${locale}/account/favorites`);
              await expect(page.getByRole("main").getByRole("article")).toHaveCount(3);
              await checkWholePage(page, 3);
            });
            await test.step("addresses", () => checkAddresses(page, locale));
          });
        await test.step("the empty account", () => checkEmptyAccount(page, locale));
      } finally {
        await shop.startCairo();
      }
    });
  }
});

const orderText = {
  ar: {
    other: "عنوان آخر",
    leftOut: "لن تكون في هذا الطلب",
    someoneElse: "التوصيل إلى شخص آخر",
    recipient: "اسم من يستلم الطلب",
    recipientError: "اكتبي الاسم، من حرفين إلى ١٠٠ حرف",
    place: "تأكيد الطلب",
    placed: "شكراً لكِ، وصلنا طلبكِ",
    copy: "انسخي رقم الطلب",
    copied: "تم نسخ رقم الطلب",
    overLimit: /^أقصى إجمالي للطلب الواحد/,
    tooMany: "لديكِ طلبات لم تصل بعد",
    progress: "حالة الطلب",
    cancel: "ألغي الطلب",
    cancelling: "هل تريدين إلغاء هذا الطلب؟",
    reason: "ما سبب الإلغاء؟",
    choose: "اختاري السبب",
    cancelNow: "تأكيد الإلغاء",
    cancelled: "تم إلغاء طلبكِ",
  },
  en: {
    other: "Another address",
    leftOut: "Not in this order",
    someoneElse: "Deliver to someone else",
    recipient: "Recipient’s name",
    recipientError: "Enter the name, 2 to 100 characters",
    place: "Place order",
    placed: "Thank you, we have your order",
    copy: "Copy the order number",
    copied: "Order number copied",
    overLimit: /^The most one order can come to is/,
    tooMany: "You have orders that haven’t arrived yet",
    progress: "Order status",
    cancel: "Cancel order",
    cancelling: "Cancel this order?",
    reason: "Why are you cancelling?",
    choose: "Choose a reason",
    cancelNow: "Cancel the order",
    cancelled: "Your order is cancelled",
  },
} as const;

type Quote = components["schemas"]["CheckoutView"];
const quotes = /\/api\/v1\/checkout\?/;

/** Something in the way of her order. The server's own refusals are tested with it; here only how they look and read. */
async function withQuote(page: Page, change: (quote: Quote) => Partial<Quote>) {
  await page.unroute(quotes);
  await page.route(quotes, async (route) => {
    const answer = await route.fetch();
    const quote = (await answer.json()) as Quote;
    await route.fulfill({ response: answer, json: { ...quote, ...change(quote) } });
  });
}

/** The page as it opens, with a piece that is left out, then each part that opens or refuses something. */
async function checkCheckout(page: Page, locale: "ar" | "en") {
  const { main, field, press } = inMain(page, locale);
  const text = orderText[locale];
  const radio = (name: string) => main.getByRole("radio", { name });
  const place = main.getByRole("button", { name: text.place, exact: true });
  await page.goto(`${storefront}/${locale}/checkout`);
  await expect(radio("المنزل")).toBeChecked();
  await expect(main.getByRole("heading", { level: 3, name: text.leftOut })).toBeVisible();
  await checkWholePage(page, 0);

  // The arrows choose another address. Its form opens below, and the focus stays where she is.
  await radio("المنزل").focus();
  await page.keyboard.press("ArrowDown");
  await expect(radio(text.other)).toBeChecked();
  await expect(radio(text.other)).toBeFocused();
  await walkToFooter(page, 0);
  await expect(place).not.toHaveAttribute("aria-busy");
  await press(text.place);
  const governorate = main.getByRole("combobox", { name: accountText[locale].governorate });
  await expect(governorate).toBeFocused();
  await expect(governorate).toHaveAccessibleDescription(accountText[locale].governorateError);
  await noSidewaysScroll(page);
  expect(await violations(page, "main")).toEqual([]);

  await radio(text.other).focus();
  await page.keyboard.press("ArrowUp");
  await expect(radio("المنزل")).toBeChecked();
  await main.getByRole("checkbox", { name: text.someoneElse }).focus();
  await page.keyboard.press("Space");
  await expect(field(text.recipient)).toBeVisible();
  await expect(place).not.toHaveAttribute("aria-busy");
  await press(text.place);
  await expect(field(text.recipient)).toBeFocused();
  await expect(field(text.recipient)).toHaveAccessibleDescription(text.recipientError);
  await noSidewaysScroll(page);
  expect(await violations(page, "main")).toEqual([]);
}

/** Her orders, one of them, and the question before cancelling it. */
async function checkOrders(page: Page, locale: "ar" | "en", number: string) {
  const { main, press } = inMain(page, locale);
  const text = orderText[locale];
  await page.goto(`${storefront}/${locale}/account/orders`);
  await expect(main.getByText(number, { exact: true })).toBeVisible();
  await checkWholePage(page, 0);

  await page.goto(`${storefront}/${locale}/account/orders/${number}`);
  await expect(main.getByRole("heading", { level: 2, name: text.progress })).toBeVisible();
  await checkWholePage(page, 0);
  await press(text.cancel);
  const dialog = page.getByRole("dialog", { name: text.cancelling });
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: text.cancelNow, exact: true }).focus();
  await page.keyboard.press("Enter");
  const reason = dialog.getByRole("combobox", { name: text.reason });
  await expect(reason).toBeFocused();
  await expect(reason).toHaveAccessibleDescription(text.choose);
  expect(await violations(page, "dialog[open]")).toEqual([]);
  await checkTrap(page, dialog, 5);
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(main.getByRole("button", { name: text.cancel, exact: true })).toBeFocused();
}

const codeText = {
  ar: {
    open: "عندكِ كود خصم؟",
    field: "كود الخصم",
    remove: /^إزالة الكود/,
    applied: /^تم تطبيق الكود/,
    tooLittle: /^أضيفي .+ لاستخدام الكود$/,
    discount: /^الخصم \(/,
    free: "شحن مجاني",
    decrease: "إنقاص",
  },
  en: {
    open: "Have a discount code?",
    field: "Discount code",
    remove: /^Remove code/,
    applied: /^Code .+ is applied$/,
    tooLittle: /^Add .+ to use this code$/,
    discount: /^Discount \(/,
    free: "Free shipping",
    decrease: "Decrease",
  },
} as const;

/**
 * Her discount code (012) from the keyboard: the field opens, refuses one code, takes another, which waits when the bag gets
 * smaller and is then removed. The focus is never lost.
 * @param part The drawer or the page.
 * @param whole Looks at everything around it while the code is applied.
 */
async function checkCode(
  page: Page,
  part: Locator,
  scope: string,
  locale: "ar" | "en",
  codes: { refused: string; applied: string },
  { whole, makeItWait }: { whole: () => Promise<void>; makeItWait: () => Promise<void> },
) {
  const text = codeText[locale];
  const opener = part.getByRole("button", { name: text.open });
  const field = part.getByRole("textbox", { name: text.field });
  const remove = part.getByRole("button", { name: text.remove });
  const discount = part.locator("dt").filter({ hasText: text.discount });
  const clean = async () => {
    await noSidewaysScroll(page);
    expect(await violations(page, scope)).toEqual([]);
  };

  await opener.focus();
  await page.keyboard.press("Enter");
  await expect(field).toBeFocused();
  await clean();

  await page.keyboard.type(codes.refused);
  await page.keyboard.press("Enter");
  await expect(field).toHaveAccessibleDescription(text.tooLittle);
  await expect(field).toHaveValue(codes.refused);
  await expect(field).toBeFocused();
  await clean();

  await page.keyboard.press("ControlOrMeta+A");
  await page.keyboard.type(codes.applied);
  await page.keyboard.press("Enter");
  await expect(discount).toBeVisible();
  const chip = part
    .locator("[data-coupon-focus]")
    .filter({ has: page.getByRole("button", { name: text.remove }) });
  await expect(chip).toBeFocused();
  await expect(chip).not.toHaveCSS("outline-style", "none");
  await expect(part.getByRole("status").filter({ hasText: text.applied })).toHaveCount(1);
  await clean();
  await whole();

  await makeItWait();
  await expect(part.getByRole("status").filter({ hasText: text.tooLittle })).toBeVisible();
  await expect(discount).toHaveCount(0);
  await clean();
  await remove.focus();
  await page.keyboard.press("Enter");
  await expect(opener).toBeFocused();
  await expect(opener).not.toHaveCSS("outline-style", "none");
}

test.describe("the checkout and her orders", () => {
  let shop: Awaited<ReturnType<typeof openShop>>;
  let bag: [Piece, number][];

  test.beforeAll(async ({ browser }) => {
    test.setTimeout(120_000);
    shop = await openShop(browser, { "فستان سهرة من الساتان": 1200, "وشاح حرير": 300 });
    bag = [
      [shop.piece("فستان سهرة من الساتان"), 1],
      [shop.piece("وشاح حرير"), 2],
    ];
  });

  test.afterAll(() => shop.close());

  for (const [locale, colorScheme] of [
    ["ar", "light"],
    ["en", "light"],
    ["ar", "dark"],
    ["en", "dark"],
  ] as const)
    test(`${locale} ${colorScheme}: ordering and following the order work from the keyboard at every width`, async ({
      page,
      context,
    }) => {
      test.setTimeout(240_000);
      const { main, press } = inMain(page, locale);
      const text = orderText[locale];
      await page.emulateMedia({ colorScheme });
      await context.grantPermissions(["clipboard-read", "clipboard-write"], { origin: storefront });
      await registerCustomer(context, newPhone(), "مريم أحمد");
      await saveAddress(context, "المنزل");
      await fillBag(context, bag);

      let number = "";
      await test.step("one press places it", async () => {
        await page.goto(`${storefront}/${locale}/checkout`);
        await expect(page.locator("html")).toHaveAttribute("data-theme", colorScheme);
        await expect(main.getByRole("radio", { name: "المنزل" })).toBeChecked();
        await press(text.place);
        await expect(page).toHaveURL(/\/checkout\/success\/DK-/);
        number = new URL(page.url()).pathname.split("/").at(-1) ?? "";
        await expect(main.getByRole("heading", { level: 1, name: text.placed })).toBeVisible();
        await press(text.copy);
        await expect(main.getByRole("status")).toHaveText(text.copied);
      });

      await fillBag(context, bag);
      for (const width of widths)
        await test.step(`at ${width}px`, async () => {
          await page.setViewportSize({ width, height: 844 });
          await withQuote(page, ({ lines }) => ({
            leftOut: lines
              .slice(0, 1)
              .map((line) => ({ ...line, available: false, warnings: ["OUT_OF_STOCK"] })),
          }));
          await test.step("the checkout", () => checkCheckout(page, locale));
          await test.step("the confirmation", async () => {
            await page.goto(`${storefront}/${locale}/checkout/success/${number}`);
            await expect(main.getByRole("heading", { level: 1, name: text.placed })).toBeVisible();
            await checkWholePage(page, 0);
          });
          await test.step("her orders", () => checkOrders(page, locale, number));
        });

      for (const width of [320, 1280])
        await test.step(`what stops an order at ${width}px`, async () => {
          await page.setViewportSize({ width, height: 844 });
          await withQuote(page, () => ({ blockedBy: "COD_LIMIT_EXCEEDED", maxTotal: 1000 }));
          await page.goto(`${storefront}/${locale}/checkout`);
          await expect(main.getByRole("status").filter({ hasText: text.overLimit })).toBeVisible();
          await checkWholePage(page, 0);
          await withQuote(page, () => ({ blockedBy: "TOO_MANY_OPEN_ORDERS" }));
          await page.goto(`${storefront}/${locale}/checkout`);
          await expect(main.getByRole("heading", { name: text.tooMany })).toBeVisible();
          await checkWholePage(page, 0);
        });

      await test.step("cancelling it for good", async () => {
        await page.goto(`${storefront}/${locale}/account/orders/${number}`);
        await press(text.cancel);
        const dialog = page.getByRole("dialog", { name: text.cancelling });
        await dialog.getByRole("combobox", { name: text.reason }).selectOption("ChangedMind");
        await dialog.getByRole("button", { name: text.cancelNow, exact: true }).focus();
        await page.keyboard.press("Enter");
        await expect(main.getByRole("heading", { level: 2, name: text.progress })).toBeFocused();
        await expect(page.getByRole("status").filter({ hasText: text.cancelled })).toBeVisible();
        expect(await violations(page)).toEqual([]);
      });
    });

  for (const [locale, colorScheme] of [
    ["ar", "light"],
    ["en", "light"],
    ["ar", "dark"],
    ["en", "dark"],
  ] as const)
    test(`${locale} ${colorScheme}: a discount code works from the keyboard in the drawer, the bag and the checkout`, async ({
      page,
      context,
    }) => {
      test.setTimeout(300_000);
      const { main } = inMain(page, locale);
      const text = codeText[locale];
      // The bag comes to 1800. A guest is told that the rule about the customer is checked later.
      const codes = {
        applied: await shop.makeCoupon({ minSubtotal: 1800, perCustomerLimit: 1 }),
        refused: await shop.makeCoupon({ minSubtotal: 5000 }),
      };
      const free = await shop.makeCoupon({ type: "FreeShipping", value: null });
      const scarf = shop.piece("وشاح حرير");
      const scarves = async (quantity: number) => {
        const saved = await context.request.patch(
          `${storefront}/api/v1/cart/items/${scarf.variantId}`,
          { data: { quantity } },
        );
        expect(saved.ok(), await saved.text()).toBe(true);
      };
      // The narrowest and a usual phone, the narrowest page with the summary beside the lines, and a wide one.
      const layouts = [320, 390, 1024, 1440];
      await page.emulateMedia({ colorScheme });
      await fillBag(context, bag);

      for (const width of layouts)
        await test.step(`a guest at ${width}px`, async () => {
          await page.setViewportSize({ width, height: 844 });
          const drawer = page.getByRole("dialog", { name: bagText[locale].bag });
          /** The scarves were added last, so they are the first line. */
          const oneLess = (part: Locator) => async () => {
            await part.getByRole("button", { name: text.decrease }).first().focus();
            await page.keyboard.press("Enter");
          };
          await test.step("the drawer", async () => {
            await page.goto(`${storefront}/${locale}`);
            await expect(page.locator("html")).toHaveAttribute("data-theme", colorScheme);
            const icon = page.getByRole("banner").getByRole("link", { name: bagText[locale].icon });
            await expect(icon).toHaveAccessibleName(/[3٣]/);
            await icon.focus();
            await page.keyboard.press("Enter");
            await expect(drawer.locator("[data-line]")).toHaveCount(2);
            await checkCode(page, drawer, "dialog[open]", locale, codes, {
              whole: () => checkTrap(page, drawer, 12),
              makeItWait: oneLess(drawer),
            });
          });
          await scarves(2);
          await test.step("the bag's page", async () => {
            await page.goto(`${storefront}/${locale}/cart`);
            await expect(main.locator("[data-line]")).toHaveCount(2);
            await checkCode(page, main, "main", locale, codes, {
              whole: () => checkWholePage(page, 2, true),
              makeItWait: oneLess(main),
            });
          });
          await scarves(2);
        });

      await registerCustomer(context, newPhone(), "مريم أحمد");
      await saveAddress(context, "المنزل");
      const checkout = async () => {
        await page.goto(`${storefront}/${locale}/checkout`);
        await expect(main.getByRole("radio", { name: "المنزل" })).toBeChecked();
      };
      for (const width of layouts)
        await test.step(`the checkout at ${width}px`, async () => {
          await page.setViewportSize({ width, height: 844 });
          await checkout();
          await checkCode(page, main, "main", locale, codes, {
            whole: () => checkWholePage(page, 0, true),
            makeItWait: async () => {
              await scarves(1);
              await checkout();
            },
          });
          await scarves(2);
        });

      await test.step("a code for free delivery", async () => {
        await putCode(context, free);
        for (const width of [320, 1440]) {
          await page.setViewportSize({ width, height: 844 });
          for (const path of ["cart", "checkout"]) {
            await page.goto(`${storefront}/${locale}/${path}`);
            await expect(main.locator("dd").filter({ hasText: text.free })).toBeVisible();
            await noSidewaysScroll(page);
            expect(await violations(page, "main")).toEqual([]);
          }
        }
      });

      await test.step("an order with a discount", async () => {
        await putCode(context, codes.applied);
        const number = await orderBag(context);
        for (const width of [320, 1440]) {
          await page.setViewportSize({ width, height: 844 });
          for (const path of [`checkout/success/${number}`, `account/orders/${number}`]) {
            await page.goto(`${storefront}/${locale}/${path}`);
            await expect(main.locator("dt").filter({ hasText: text.discount })).toBeVisible();
            await noSidewaysScroll(page);
            expect(await violations(page)).toEqual([]);
          }
        }
      });
    });
});

const reviewText = {
  ar: {
    block: "تقييم المنتج",
    open: "قيّمي المنتج",
    firstStar: "نجمة واحدة",
    noStars: "اختاري عدد النجوم أولاً.",
    comment: "تعليقكِ (اختياري)",
    link: /لا يمكن نشر روابط/,
    send: "إرسال التقييم",
    thanks: "شكراً لتقييمكِ",
    erase: "حذف التقييم",
    eraseNow: "احذفي التقييم",
    erased: "تم حذف تقييمكِ",
    all: "آراء عملائنا",
    next: "التقييم التالي",
    second: /^(التقييم ٢ من|التقييمات من ٢ إلى)/,
    more: "اعرضي آراء أكثر",
    showAll: "عرض كل الآراء",
    mine: "تقييماتي",
    eraseMine: /^حذف تقييم /,
    noneYet: "لا توجد تقييمات بعد",
  },
  en: {
    block: "Ratings",
    open: "Rate this product",
    firstStar: "1 star",
    noStars: "Choose a number of stars first.",
    comment: "Your comment (optional)",
    link: /Links and email addresses can’t be published/,
    send: "Send rating",
    thanks: "Thanks for your rating",
    erase: "Delete review",
    eraseNow: "Delete review",
    erased: "Your review was deleted",
    all: "What our customers say",
    next: "Next review",
    second: /^(Review 2 of|Reviews 2–)/,
    more: "Load more reviews",
    showAll: "Show all reviews",
    mine: "My reviews",
    eraseMine: /^Delete your review of /,
    noneYet: "No reviews yet",
  },
} as const;

/** The different products that the page links to: `walkToFooter` meets each of them. */
const linkedProducts = (page: Page) =>
  page
    .locator(pathToProduct)
    .evaluateAll((links) => new Set(links.map((link) => link.getAttribute("href"))).size);

/** The rating block (013) from the open form to the review that she deletes again, so the next width starts as this one did. */
async function checkRating(page: Page, locale: "ar" | "en", path: string) {
  const text = reviewText[locale];
  const block = page.getByRole("region", { name: text.block });
  const button = (name: string) => block.getByRole("button", { name, exact: true });
  const comment = block.getByRole("textbox", { name: text.comment });
  const press = async (name: string) => {
    await button(name).focus();
    await page.keyboard.press("Enter");
  };
  const clean = async () => {
    await noSidewaysScroll(page);
    expect(await violations(page, "main")).toEqual([]);
  };
  await page.goto(path);
  await press(text.open);
  const star = block.getByRole("radio", { name: text.firstStar });
  await expect(star).toBeFocused();
  await checkWholePage(page, await linkedProducts(page), true);

  await press(text.send);
  await expect(star).toBeFocused();
  await expect(block.getByText(text.noStars)).toBeVisible();
  await clean();

  await page.keyboard.press("Space");
  await expect(star).toBeChecked();
  await comment.focus();
  await page.keyboard.type("example.com");
  await press(text.send);
  await expect(comment).toBeFocused();
  await expect(comment).toHaveAccessibleDescription(text.link);
  await clean();

  await page.keyboard.press("ControlOrMeta+A");
  await page.keyboard.type("قماش ناعم");
  await press(text.send);
  await expect(block.getByText(text.thanks)).toBeVisible();
  await expect(block.locator("[data-own-rating]")).toBeFocused();
  await clean();

  await press(text.erase);
  const dialog = page.getByRole("dialog", { name: text.erase });
  await expect(dialog).toBeVisible();
  expect(await violations(page, "dialog[open]")).toEqual([]);
  await checkTrap(page, dialog, 4);
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(button(text.erase)).toBeFocused();
  await page.keyboard.press("Enter");
  await dialog.getByRole("button", { name: text.eraseNow, exact: true }).focus();
  await page.keyboard.press("Enter");
  await expect(page.getByText(text.erased)).toBeVisible();
  await expect(button(text.open)).toBeFocused();
}

/** Everybody's comments: the list with its next page, a filter that finds nothing, and the section of the home page. */
async function checkReviews(page: Page, locale: "ar" | "en") {
  const text = reviewText[locale];
  const main = page.getByRole("main");
  const cards = main.getByRole("list", { name: text.all }).getByRole("article");
  await page.goto(`${storefront}/${locale}/reviews`);
  await expect(cards).toHaveCount(12);
  await checkWholePage(page, await linkedProducts(page));
  await main.getByRole("link", { name: text.more }).focus();
  await page.keyboard.press("Enter");
  await expect(cards.nth(12).locator(":focus")).toHaveCount(1);
  await expect(cards.nth(12).locator(":focus")).not.toHaveCSS("outline-style", "none");
  await noSidewaysScroll(page);
  expect(await violations(page, "main")).toEqual([]);

  // Nobody in these tests gives a published comment two stars.
  await page.goto(`${storefront}/${locale}/reviews?stars=2`);
  await expect(main.getByRole("link", { name: text.showAll })).toBeVisible();
  await checkWholePage(page, 0);

  await page.goto(`${storefront}/${locale}`);
  const row = main.getByRole("list", { name: text.all });
  const next = main.getByRole("button", { name: text.next });
  // Until the script has measured the row, there is nothing to move.
  await expect(next).toHaveAttribute("aria-disabled", "false");
  await next.focus();
  await page.keyboard.press("Enter");
  await expect(main.getByRole("status").filter({ hasText: text.second })).toHaveCount(1);
  await expect(next).toBeFocused();
  await expect(row.getByRole("article").nth(1)).toBeInViewport();
  await noSidewaysScroll(page);
  expect(await violations(page, "main")).toEqual([]);
}

/** Her own, each with another state, and the question before deleting one. */
async function checkMyReviews(page: Page, locale: "ar" | "en") {
  const text = reviewText[locale];
  const main = page.getByRole("main");
  await page.goto(`${storefront}/${locale}/account/reviews`);
  await expect(main.getByRole("list", { name: text.mine }).getByRole("article")).toHaveCount(4);
  // Each has two: the page and the form on it.
  await checkWholePage(page, 8);

  const erase = main.getByRole("button", { name: text.eraseMine }).first();
  await erase.focus();
  await page.keyboard.press("Enter");
  const dialog = page.getByRole("dialog", { name: text.erase });
  await expect(dialog).toBeVisible();
  expect(await violations(page, "dialog[open]")).toEqual([]);
  await checkTrap(page, dialog, 4);
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(erase).toBeFocused();
}

test.describe("rating and reading reviews", () => {
  const [rated, published, declined, stars, waiting] = [
    "عباية مقيّمة",
    "فستان منشور",
    "قميص غير منشور",
    "تنورة بنجوم فقط",
    "وشاح ينتظر",
  ] as const;
  let shop: Awaited<ReturnType<typeof openShop>>;

  const send = async (request: APIRequestContext, piece: Piece, rating: number, said?: string) => {
    const sent = await request.put(`${storefront}/api/v1/products/${piece.id}/my-review`, {
      data: { rating, comment: said },
    });
    expect(sent.ok(), await sent.text()).toBe(true);
  };

  test.beforeAll(async ({ browser, playwright }) => {
    test.setTimeout(120_000);
    shop = await openShop(browser, {
      [rated]: 900,
      [published]: 1200,
      [declined]: 400,
      [stars]: 500,
      [waiting]: 300,
    });
    // More than a page, short and long, in both languages.
    for (let index = 0; index < 13; index++) {
      const guest = await playwright.request.newContext();
      const said = ["قماش ناعم", "Lovely fabric, and it fits as the size guide says. ".repeat(12)];
      await send(guest, shop.piece(rated), index % 2 ? 5 : 4, said[index % 2]);
      await guest.dispose();
    }
    await shop.decide(rated, "Approved");
  });

  test.afterAll(() => shop.close());

  for (const [locale, colorScheme] of [
    ["ar", "light"],
    ["en", "light"],
    ["ar", "dark"],
    ["en", "dark"],
  ] as const)
    test(`${locale} ${colorScheme}: they work from the keyboard at every width`, async ({
      page,
    }) => {
      test.setTimeout(240_000);
      const text = reviewText[locale];
      await page.emulateMedia({ colorScheme });
      await registerCustomer(page.context(), newPhone(), "مريم أحمد");
      await send(page.request, shop.piece(published), 5, "خياطة متقنة");
      await send(page.request, shop.piece(declined), 1, "لا يعجبني");
      await send(page.request, shop.piece(stars), 3);
      await send(page.request, shop.piece(waiting), 4, "لون هادئ");
      await shop.decide(published, "Approved");
      await shop.decide(declined, "Declined");
      const path = `${storefront}${shop.piece(rated).path.replace("/ar/", `/${locale}/`)}`;
      await inStore(page, `${storefront}/${locale}`, async () => {
        await expect(page.getByRole("list", { name: text.all })).toBeAttached({ timeout: 2000 });
      });
      await expect(page.locator("html")).toHaveAttribute("data-theme", colorScheme);

      for (const width of widths)
        await test.step(`at ${width}px`, async () => {
          await page.setViewportSize({ width, height: 844 });
          await test.step("the rating block", () => checkRating(page, locale, path));
          await test.step("everybody's reviews", () => checkReviews(page, locale));
          await test.step("her own", () => checkMyReviews(page, locale));
        });

      await test.step("without any of her own", async () => {
        for (const name of [published, declined, stars, waiting])
          expect(
            (
              await page.request.delete(
                `${storefront}/api/v1/products/${shop.piece(name).id}/my-review`,
              )
            ).ok(),
          ).toBe(true);
        for (const width of [320, 1280]) {
          await page.setViewportSize({ width, height: 844 });
          await page.goto(`${storefront}/${locale}/account/reviews`);
          await expect(page.getByRole("heading", { name: text.noneYet })).toBeVisible();
          await checkWholePage(page, 0);
        }
      });
    });
});

const contactText = {
  ar: {
    map: "افتحي الخريطة",
    whatsApp: "تحدّثي معنا على واتساب",
    name: "الاسم",
    noName: "اكتبي اسمكِ.",
    phone: "رقم الهاتف",
    wrongPhone: "تحققي من الرقم",
    topic: "موضوع الرسالة",
    noTopic: "اختاري موضوع الرسالة.",
    order: "رقم الطلب (اختياري)",
    longOrder: "رقم الطلب أطول من ٣٠ حرفاً.",
    message: "رسالتكِ",
    longMessage: "الرسالة أطول من ٢٬٠٠٠ حرف.",
    send: "إرسال الرسالة",
    sending: "جارٍ إرسال رسالتكِ",
    checkFailed: "لم يكتمل التحقق، فلم تُرسل رسالتكِ.",
    tick: "ضعي علامة في المربع أسفل الزر لإكمال الإرسال.",
    sent: "وصلتنا رسالتكِ، هنرد عليكِ قريباً",
    again: "إرسال رسالة أخرى",
  },
  en: {
    map: "Open the map",
    whatsApp: "Chat with us on WhatsApp",
    name: "Name",
    noName: "Enter your name.",
    phone: "Phone number",
    wrongPhone: "Check the number",
    topic: "Topic",
    noTopic: "Choose a topic.",
    order: "Order number (optional)",
    longOrder: "The order number is longer than 30 characters.",
    message: "Your message",
    longMessage: "Your message is longer than 2,000 characters.",
    send: "Send message",
    sending: "Sending your message",
    checkFailed: "The check did not go through, so your message was not sent.",
    tick: "Tick the box under the button to finish sending.",
    sent: "We received your message",
    again: "Send another message",
  },
} as const;

/** Keeps her message on its way until the answer is called, so the form can be looked at while it is sending. */
async function holdMessage(page: Page) {
  let go = () => {};
  const held = new Promise<void>((resolve) => (go = resolve));
  await page.route(
    "**/api/v1/contact?*",
    async (route) => {
      await held;
      await route.continue();
    },
    { times: 1 },
  );
  return go;
}

/** The contact page (014) from the empty form to the confirmation. The check fails once, then asks for a tick. */
async function checkContact(page: Page, locale: "ar" | "en") {
  const text = contactText[locale];
  const main = page.getByRole("main");
  const field = (name: string) => main.getByLabel(name, { exact: true });
  const send = main.getByRole("button", { name: text.send });
  const pressSend = async () => {
    await send.focus();
    await page.keyboard.press("Enter");
  };
  const checkForm = async () => {
    await noSidewaysScroll(page);
    expect(await violations(page, "main")).toEqual([]);
  };

  await test.step("the details and the empty form", async () => {
    await page.goto(`${storefront}/${locale}/contact`);
    await expect(main.getByRole("link", { name: text.map })).toBeVisible();
    await checkWholePage(page, 0);
  });

  await test.step("every field refused", async () => {
    await field(text.order).fill("DK-".padEnd(31, "1"));
    await field(text.message).fill("كلمة ".repeat(401));
    await pressSend();
    await expect(field(text.name)).toBeFocused();
    await checkStop(page);
    for (const [name, reason] of [
      [text.name, text.noName],
      [text.phone, text.wrongPhone],
      [text.topic, text.noTopic],
      [text.order, text.longOrder],
      [text.message, text.longMessage],
    ] as const) {
      await expect(field(name)).toHaveAttribute("aria-invalid", "true");
      await expect(field(name)).toHaveAccessibleDescription(new RegExp(reason));
    }
    await checkForm();
  });

  await test.step("on its way, and a check that fails", async () => {
    await field(text.name).fill("منى عادل");
    await field(text.phone).fill(`0${newPhone()}`);
    // The system draws an open list, so choosing in it is not ours to check.
    await field(text.topic).selectOption({ index: 2 });
    await field(text.order).fill("DK-261223-4821");
    await field(text.message).fill("وصل الفستان بمقاس آخر، وأريد تبديله.");
    const go = await holdMessage(page);
    await pressSend();
    await expect(main.getByRole("status").filter({ hasText: text.sending })).toBeAttached();
    await expect(send).toBeFocused();
    await checkForm();

    go();
    const refusal = main.getByRole("alert").filter({ hasText: text.checkFailed });
    await expect(refusal).toBeVisible();
    await expect(send).toBeFocused();
    await page.keyboard.press("Shift+Tab");
    await expect(refusal.getByRole("link", { name: text.whatsApp })).toBeFocused();
    await checkStop(page);
    await checkForm();
  });

  await test.step("a box to tick", async () => {
    await expect(page.getByTitle("CAPTCHA")).toBeVisible();
    await pressSend();
    await expect(main.getByText(text.tick)).toBeVisible();
    await checkForm();
    await page.keyboard.press("Tab");
    await expect(
      page.frameLocator('[title="CAPTCHA"]').getByRole("button", { name: "CAPTCHA" }),
    ).toBeFocused();
    await page.keyboard.press("Enter");
  });

  await test.step("the confirmation", async () => {
    await expect(main.getByText(text.sent)).toBeVisible();
    await expect(main.locator("[data-sent]")).toBeFocused();
    await checkStop(page);
    await checkWholePage(page, 0, true);
    await main.getByRole("button", { name: text.again }).focus();
    await page.keyboard.press("Enter");
    await expect(field(text.topic)).toBeFocused();
    await checkStop(page);
    await checkForm();
  });
}

test.describe("writing to the shop", () => {
  test.beforeAll(({ browser }) => asOwner(browser, (page) => saveStore(page, STORE)));

  for (const [locale, colorScheme] of [
    ["ar", "light"],
    ["en", "light"],
    ["ar", "dark"],
    ["en", "dark"],
  ] as const)
    test(`${locale} ${colorScheme}: the contact page works from the keyboard at every width`, async ({
      page,
    }) => {
      test.setTimeout(240_000);
      const text = contactText[locale];
      const path = `${storefront}/${locale}/contact`;
      await page.emulateMedia({ colorScheme });
      await replaceTurnstile(page.context(), "fails", "asks");
      await inStore(page, path, async () => {
        await expect(page.getByRole("main").getByRole("link", { name: text.map })).toBeVisible({
          timeout: 2000,
        });
      });
      await expect(page.locator("html")).toHaveAttribute("data-theme", colorScheme);

      for (const width of widths)
        await test.step(`at ${width}px`, async () => {
          await page.setViewportSize({ width, height: 844 });
          await checkContact(page, locale);
        });

      await test.step("a customer finds her name and phone", async () => {
        const digits = newPhone();
        await registerCustomer(page.context(), digits, "سارة محمود");
        for (const width of [320, 1280]) {
          await page.setViewportSize({ width, height: 844 });
          await page.goto(path);
          await expect(page.getByLabel(text.phone, { exact: true })).toHaveValue(`+20${digits}`);
          await checkWholePage(page, 0);
        }
      });
    });
});
