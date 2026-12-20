import { expect, type Page, test } from "@playwright/test";
import { expectAccessible, expectToFitEveryWidth, toast } from "./support/admins";
import { dashboardUrl, signIn } from "./support/dashboard";

/** On the real API, so each test reads what is there and leaves a real change to save. */
const homePage = `${dashboardUrl}/ar/settings/store/home-sections`;
const announcementPage = `${dashboardUrl}/ar/settings/store/announcement`;

const typeOf = {
  "الواجهة الرئيسية": "Hero",
  "بطاقات الأقسام": "CategoryTiles",
  "الأكثر مبيعاً": "BestSellers",
  "صفوف الأقسام": "CategoryRows",
  "وصل حديثاً": "NewIn",
  "آراء عملائنا": "CustomerReviews",
  "شريط العروض": "PromoBand",
  "النشرة البريدية": "Newsletter",
} as const;
type Name = keyof typeof typeOf;

interface PublicSection {
  type: string;
  title: string | null;
  buttonText: string | null;
  buttonLink: string | null;
}

const saveButton = (page: Page) => page.getByRole("button", { name: "حفظ التغييرات" });
const sections = (page: Page) => page.getByRole("list", { name: "ترتيب أقسام الصفحة الرئيسية" });
const handle = (page: Page, name: string) =>
  page.getByRole("button", { name: `تغيير مكان ${name}` });
/** The name at a place in the list, which must be there. */
function at(list: Name[], index: number): Name {
  const name = list.at(index);
  if (!name) throw new Error(`The list has no place ${index}.`);
  return name;
}

const names = async (page: Page) =>
  (await sections(page).getByRole("heading", { level: 3 }).allTextContents()) as Name[];

/** Waits for this save: the toast of an earlier one may still be on screen. */
async function save(page: Page) {
  await expect(page.getByText("تغييرات غير محفوظة", { exact: true })).toBeVisible();
  await saveButton(page).click();
  await expect(page.getByText("كل التغييرات محفوظة", { exact: true })).toBeVisible();
  await expect(toast(page, "تم حفظ التغييرات.").first()).toBeVisible();
  await expect(saveButton(page)).toBeDisabled();
}

/** What the storefront's home page will be built from, through the dashboard's own path to the API. */
async function publicSections(page: Page, lang = "ar") {
  const response = await page.request.get(`${dashboardUrl}/api/v1/home-sections?lang=${lang}`);
  expect(response.ok()).toBe(true);
  return (await response.json()) as PublicSection[];
}

async function publicAnnouncement(page: Page) {
  const response = await page.request.get(`${dashboardUrl}/api/v1/settings/public?lang=ar`);
  expect(response.ok()).toBe(true);
  return ((await response.json()) as { announcement: Record<string, string | null> | null })
    .announcement;
}

/** The visible sections of the tab, in order, as the public list names them. */
async function shownTypes(page: Page) {
  const types: string[] = [];
  for (const name of await names(page)) {
    const isHidden = await sections(page)
      .getByRole("listitem")
      .filter({ has: page.getByRole("heading", { name, exact: true }) })
      .getByText("مخفي", { exact: true })
      .isVisible();
    if (!isHidden) types.push(typeOf[name]);
  }
  return types;
}

/** A section's settings drawer, opened from its row. */
async function openSettings(page: Page, name: Name) {
  await page.getByRole("button", { name: `تعديل ${name}` }).click();
  const drawer = page.getByRole("dialog", { name: `إعدادات ${name}` });
  await expect(drawer).toBeVisible();
  return drawer;
}

async function closeSettings(page: Page) {
  await page.getByRole("button", { name: "تم", exact: true }).click();
  await expect(page.getByRole("dialog")).toBeHidden();
}

async function openHome(page: Page) {
  await page.goto(homePage);
  await expect(handle(page, "الواجهة الرئيسية")).toBeVisible();
}

test.beforeEach(async ({ page }) => {
  test.slow();
  await signIn(page);
});

test.describe("home sections", () => {
  test.beforeEach(async ({ page }) => openHome(page));

  test("are ordered with the keyboard and the mouse, and the public list follows", async ({
    page,
  }) => {
    const before = await names(page);

    // The keyboard: the second section one place down.
    await handle(page, at(before, 1)).focus();
    for (const key of ["Space", "ArrowDown", "Space"]) {
      await page.keyboard.press(key);
      // dnd-kit listens for the next key only a moment after the last one.
      await page.waitForTimeout(100);
    }
    await expect
      .poll(() => names(page))
      .toEqual([before[0], before[2], before[1], ...before.slice(3)]);
    await save(page);
    expect((await publicSections(page)).map(({ type }) => type)).toEqual(await shownTypes(page));

    // The mouse: the last section dragged one place up, both on screen.
    const now = await names(page);
    const [last, beforeLast] = [at(now, -1), at(now, -2)];
    await handle(page, last).scrollIntoViewIfNeeded();
    const from = await handle(page, last).boundingBox();
    const to = await handle(page, beforeLast).boundingBox();
    if (!from || !to) throw new Error("The handles are not drawn.");
    await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
    await page.mouse.down();
    await page.mouse.move(from.x + from.width / 2, from.y - 10, { steps: 5 });
    await page.mouse.move(to.x + to.width / 2, to.y, { steps: 20 });
    await page.mouse.up();
    const expected = [...now.slice(0, -2), last, beforeLast];
    await expect.poll(() => names(page)).toEqual(expected);
    await save(page);
    await page.reload();

    await expect.poll(() => names(page)).toEqual(expected);
    expect((await publicSections(page)).map(({ type }) => type)).toEqual(await shownTypes(page));
  });

  test("a hidden section leaves the public list and stays in the tab", async ({ page }) => {
    const promo = page.getByRole("button", { name: /^(إخفاء|إظهار) شريط العروض$/ });
    // Shown first, so that hiding it is a change whatever an earlier run left.
    if ((await promo.getAttribute("aria-label")) === "إظهار شريط العروض") {
      await promo.click();
      await save(page);
    }

    await page.getByRole("button", { name: "إخفاء شريط العروض" }).click();
    await save(page);

    expect((await publicSections(page)).map(({ type }) => type)).not.toContain("PromoBand");
    await page.reload();
    await expect(page.getByRole("button", { name: "إظهار شريط العروض" })).toBeVisible();
  });

  test("the hero's title and button are edited in its drawer", async ({ page }) => {
    const hero = page.getByRole("button", { name: "إخفاء الواجهة الرئيسية" });
    if (!(await hero.isVisible()))
      await page.getByRole("button", { name: "إظهار الواجهة الرئيسية" }).click();
    const word = `تشكيلة ${Date.now() % 100_000}`;

    const drawer = await openSettings(page, "الواجهة الرئيسية");
    await drawer.getByLabel("العنوان بالعربي").fill(word);
    await drawer.getByLabel("العنوان بالإنجليزي").fill(`Edit ${Date.now() % 100_000}`);
    await drawer.getByLabel("نص الزر بالعربي").fill("تسوّقي التشكيلة");
    await drawer.getByLabel("نص الزر بالإنجليزي").fill("Shop the edit");
    await drawer.getByLabel("رابط الزر").fill("/categories/winter");
    await closeSettings(page);
    await save(page);

    const shown = (await publicSections(page)).find(({ type }) => type === "Hero");
    expect(shown).toEqual(
      expect.objectContaining({
        title: word,
        buttonText: "تسوّقي التشكيلة",
        buttonLink: "/categories/winter",
      }),
    );
  });

  test("a count out of range is refused before saving", async ({ page }) => {
    const drawer = await openSettings(page, "وصل حديثاً");
    await drawer.getByLabel("عدد المنتجات", { exact: true }).fill("٣٠");
    await closeSettings(page);
    await saveButton(page).click();

    // The drawer opens again to show why, and the row says so too.
    const again = page.getByRole("dialog", { name: "إعدادات وصل حديثاً" });
    await expect(again.getByLabel("عدد المنتجات", { exact: true })).toHaveAccessibleDescription(
      "اختاري عدداً من ٤ إلى ٢٤.",
    );
    await closeSettings(page);
    await expect(page.getByText("في إعدادات هذا القسم أخطاء.")).toBeVisible();
    await expect(page.getByText("صحّحي الأخطاء ثم احفظي.")).toBeVisible();
  });
});

test("the announcement is public while it is on", async ({ page }) => {
  await page.goto(announcementPage);
  const on = page.getByRole("switch", { name: "مفعّل" });
  const text = `شحن مجاني ${Date.now() % 100_000}`;

  await page.getByLabel("النص بالعربي").fill(text);
  await page.getByLabel("النص بالإنجليزي").fill("Free shipping on orders over EGP 1,500");
  await page.getByLabel("الرابط", { exact: true }).fill("/new");
  await page.getByLabel("يبدأ في (اختياري)").fill("");
  await page.getByLabel("ينتهي في (اختياري)").fill("");
  await on.check();
  // The preview is the storefront's bar, on desktop and on a phone.
  await expect(page.getByText(text)).toHaveCount(2);
  await save(page);

  expect(await publicAnnouncement(page)).toEqual({ text, link: "/new" });

  await on.uncheck();
  await save(page);
  expect(await publicAnnouncement(page)).toBeNull();
});

test("an announcement that ends before it starts is refused", async ({ page }) => {
  await page.goto(announcementPage);
  await page.getByLabel("يبدأ في (اختياري)").fill("2027-01-10T10:00");
  await page.getByLabel("ينتهي في (اختياري)").fill("2027-01-09T10:00");
  await saveButton(page).click();

  await expect(page.getByLabel("ينتهي في (اختياري)")).toHaveAccessibleDescription(
    "اختاري نهاية بعد البداية.",
  );
});

for (const colorScheme of ["light", "dark"] as const) {
  test(`both tabs are accessible and fit every width, ${colorScheme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
    await openHome(page);
    await expectAccessible(page);
    await expectToFitEveryWidth(page);
    // The drawer on its own, over the page.
    await openSettings(page, "الواجهة الرئيسية");
    await expectAccessible(page);
    await expectToFitEveryWidth(page);
    await closeSettings(page);

    await page.goto(announcementPage);
    await expect(page.getByLabel("النص بالعربي")).toBeVisible();
    await expectAccessible(page);
    await expectToFitEveryWidth(page);
    await page.setViewportSize({ width: 390, height: 844 });
    await expectAccessible(page);
  });
}
