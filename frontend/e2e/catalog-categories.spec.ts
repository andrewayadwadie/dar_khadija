import { expect, type Locator, type Page, test } from "@playwright/test";
import type { components } from "../packages/api-client/src/schema";
import { toast } from "./support/admins";
import { dashboardUrl, signIn } from "./support/dashboard";

type CategoryNode = components["schemas"]["CategoryNode"];

/** On the real API: the category tree run from the dashboard (US1). */
test.use({ baseURL: dashboardUrl });

const categoriesPage = "/ar/catalog/categories";
/** Names unique to each run, so that links never clash with what an earlier one left. */
function namesFor(run: string) {
  return {
    parent: { ar: `فساتين ${run}`, en: `Dresses ${run}` },
    child: { ar: `فساتين سهرة ${run}`, en: `Evening ${run}` },
    other: { ar: `عبايات ${run}`, en: `Abayas ${run}` },
  };
}
let names = namesFor("");

const tree = (page: Page) => page.getByRole("list", { name: "الأقسام" });
const rowOf = (page: Page, name: string) =>
  tree(page)
    .getByRole("listitem")
    .filter({ has: page.getByRole("button", { name: `تعديل ${name}`, exact: true }) });
const handleOf = (page: Page, name: string) =>
  page.getByRole("button", { name: `تغيير مكان ${name}`, exact: true });

/** The API as the signed-in admin: a fresh access token from her refresh cookie. */
async function api(page: Page, method: "GET" | "DELETE", path: string) {
  const renewal = await page.request.post("/api/v1/admin/auth/refresh", {
    headers: { Origin: dashboardUrl },
  });
  const { accessToken } = (await renewal.json()) as { accessToken: string };
  return page.request.fetch(`/api/v1/admin${path}`, {
    method,
    headers: { Authorization: `Bearer ${accessToken}`, Origin: dashboardUrl },
  });
}

async function readTree(page: Page): Promise<CategoryNode[]> {
  const answer = await api(page, "GET", "/categories");
  expect(answer.ok()).toBe(true);
  return (await answer.json()) as CategoryNode[];
}

const find = (nodes: CategoryNode[], nameAr: string) =>
  nodes.flatMap((top) => [top, ...top.children]).find((node) => node.nameAr === nameAr);

async function add(page: Page, names: { ar: string; en: string }, opener: Locator) {
  await opener.click();
  const drawer = page.getByRole("dialog");
  await drawer.getByLabel("الاسم بالعربي").fill(names.ar);
  await drawer.getByLabel("الاسم بالإنجليزي").fill(names.en);
  await drawer.getByRole("button", { name: "إضافة القسم" }).click();
  await expect(toast(page, "أُضيف القسم")).toBeVisible();
  await expect(rowOf(page, names.ar)).toBeVisible();
}

async function saveOrder(page: Page) {
  const save = page.getByRole("button", { name: "حفظ الترتيب" });
  // dnd-kit can swallow a click that comes right after a drop; a second click is harmless.
  await expect(async () => {
    if (await save.isVisible()) await save.click();
    await expect(toast(page, "حُفظ الترتيب")).toBeVisible({ timeout: 2_000 });
  }).toPass();
  await expect(page.getByText("تغيّر الترتيب")).toHaveCount(0);
}

const announcement = (page: Page) => page.locator('p[role="status"][aria-live="assertive"]');
/** A place as the dashboard says it in Arabic. */
const place = (n: number) => new Intl.NumberFormat("ar-EG").format(n);

/** Lifts a row by keyboard, trying again if the tree was still settling after a save. */
async function lift(page: Page, name: string) {
  await expect(async () => {
    await handleOf(page, name).focus();
    await page.keyboard.press("Space");
    await expect(announcement(page)).toContainText(`تم رفع ${name}`, { timeout: 1_000 });
  }).toPass();
  // dnd-kit starts listening for the arrows a moment after the lift.
  await page.waitForTimeout(150);
}

/** Presses each key once dnd-kit has announced the one before. */
async function press(page: Page, ...keys: string[]) {
  for (const key of keys) {
    const before = await announcement(page).textContent();
    await page.keyboard.press(key);
    await expect(announcement(page)).not.toHaveText(before ?? "");
  }
}

test.beforeEach(() => {
  names = namesFor(`${Date.now().toString(36)}${test.info().repeatEachIndex}`);
});

/** Removes this test's categories, and any an interrupted earlier run left: children first. */
async function cleanUp(page: Page) {
  const leftover = /^(Dresses|Evening|Abayas) [0-9a-z]{8,}$/;
  const nodes = await readTree(page);
  const doomed = [...nodes.flatMap((top) => top.children), ...nodes].filter((node) =>
    leftover.test(node.nameEn),
  );
  for (const node of doomed) {
    const answer = await api(page, "DELETE", `/categories/${node.id}`);
    expect(answer.ok(), `delete ${node.nameEn}`).toBe(true);
  }
}

test.afterEach(async ({ page }) => {
  await cleanUp(page);
});

test("a category tree is built, ordered by mouse and keyboard, and kept to two levels", async ({
  page,
}) => {
  const { parent, child, other } = names;
  await signIn(page);
  await cleanUp(page);
  await page.goto(categoriesPage);
  await expect(page.getByRole("heading", { level: 1, name: "الأقسام" })).toBeVisible();

  // A parent, a child added from the parent's row, and another main category.
  await add(page, parent, page.getByRole("button", { name: "قسم جديد" }));
  await add(page, child, page.getByRole("button", { name: `إضافة قسم تحت ${parent.ar}` }));
  await add(page, other, page.getByRole("button", { name: "قسم جديد" }));
  await expect(rowOf(page, child.ar)).toHaveAttribute("aria-level", "2");
  expect(find(await readTree(page), child.ar)).toBeDefined();
  const parentId = find(await readTree(page), parent.ar)?.id;
  expect(
    (await readTree(page)).find((node) => node.id === parentId)?.children.map((c) => c.nameAr),
  ).toEqual([child.ar]);

  // A parent can't be deleted: the drawer says why, and so does the API.
  await page.getByRole("button", { name: `تعديل ${parent.ar}`, exact: true }).click();
  const drawer = page.getByRole("dialog");
  await expect(drawer.getByText(/تحت هذا القسم أقسام فرعية، فلا يمكن حذفه/)).toBeVisible();
  await expect(drawer.getByRole("button", { name: "حذف القسم" })).toBeDisabled();
  await drawer.getByRole("button", { name: "إلغاء" }).click();
  const refused = await api(page, "DELETE", `/categories/${parentId}`);
  expect(refused.status()).toBe(409);
  expect(((await refused.json()) as { code: string }).code).toBe("CATEGORY_HAS_PRODUCTS");

  // By mouse: the other category goes above the parent, into the parent's place among the main ones
  // (other categories may already be there, above or below).
  const mains = (await readTree(page)).map((node) => node.nameAr);
  const target = `في المكان ${place(mains.indexOf(parent.ar) + 1)} من ${place(mains.length)}`;
  // The three rows follow one another, so with the middle one centred all are on screen, and away
  // from the edges where dnd-kit scrolls the page under a held pointer.
  await rowOf(page, child.ar).evaluate((row) => row.scrollIntoView({ block: "center" }));
  const from = await handleOf(page, other.ar).boundingBox();
  const to = await rowOf(page, parent.ar).boundingBox();
  const view = page.viewportSize();
  if (!from || !to || !view) throw new Error("The rows are not on screen");
  expect(from.y + from.height, "the handle is in view").toBeLessThan(view.height);
  expect(to.y, "the parent's row is in view").toBeGreaterThan(0);
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(from.x + from.width / 2, from.y - 10, { steps: 5 });
  await page.mouse.move(from.x + from.width / 2, to.y + 10, { steps: 15 });
  await expect(announcement(page)).toHaveText(`${other.ar} الآن قسم رئيسي، ${target}.`);
  await page.mouse.up();
  // dnd-kit swallows the click that comes right after a drag, as a person would not click so soon.
  await expect(announcement(page)).toHaveText(`تم تثبيت ${other.ar} قسماً رئيسياً ${target}.`);
  await page.mouse.move(0, 0);
  await saveOrder(page);
  let saved = await readTree(page);
  const tops = saved.map((node) => node.nameAr);
  expect(tops.indexOf(other.ar)).toBe(tops.indexOf(parent.ar) - 1);

  // A third level is refused: under the child, by keyboard (in Arabic, left goes deeper).
  await lift(page, other.ar);
  await press(page, "ArrowDown", "ArrowDown", "ArrowLeft");
  await page.keyboard.press("ArrowLeft");
  await page.waitForTimeout(150);
  await page.keyboard.press("Space");
  await expect(
    page.getByRole("alert").filter({ hasText: "الأقسام مستويان بحد أقصى" }),
  ).toBeVisible();
  await expect(page.getByText("تغيّر الترتيب")).toHaveCount(0);

  // By keyboard: the child comes back to the main level with the side arrow.
  await lift(page, child.ar);
  await press(page, "ArrowRight", "Space");
  await expect(rowOf(page, child.ar)).toHaveAttribute("aria-level", "1");
  await saveOrder(page);
  saved = await readTree(page);
  expect(saved.find((node) => node.nameAr === child.ar)).toBeDefined();
  expect(find(saved, parent.ar)?.children).toEqual([]);

  // Deactivated from its row: hidden from the store, kept in the dashboard.
  await page.getByRole("switch", { name: `${other.ar} ظاهر في المتجر` }).click();
  await expect(toast(page, `أُخفي ${other.ar} من المتجر`)).toBeVisible();
  await expect(rowOf(page, other.ar)).toContainText("موقوف");
  expect(find(await readTree(page), other.ar)?.isActive).toBe(false);
});
