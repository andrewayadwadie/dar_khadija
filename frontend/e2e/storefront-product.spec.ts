import { devices, expect, type Page, test } from "@playwright/test";
import type { components } from "../packages/api-client/src/schema";
import { api, makeCategory, makeProduct, read } from "./support/catalog";
import { dashboardUrl, signIn } from "./support/dashboard";
import { inStore } from "./support/storefront";

type CategoryView = components["schemas"]["CategoryView"];
type ProductView = components["schemas"]["ProductView"];
type Lookup = {
  id: number;
  nameAr: string;
  code: null | string;
  group?: string;
  isActive: boolean;
};

const storefront = process.env.HOME_STOREFRONT_URL ?? "http://localhost:3000";

test.use({ baseURL: dashboardUrl });

/** The header's spoken bag count, "الحقيبة ٤". */
const bagCount = (page: Page) => page.getByRole("status").filter({ hasText: /^الحقيبة / });

/** Raises the quantity stepper from 1 to `quantity`. */
async function setQuantity(page: Page, quantity: number) {
  const stepper = page.getByRole("group", { name: "الكمية" });
  for (let shown = 1; shown < quantity; shown++) await stepper.getByRole("button").last().click();
}

test("a shopper chooses a colour and a size, adds it and keeps the choice in the address (US1)", async ({
  browser,
  page,
}) => {
  test.slow();
  await signIn(page);
  const run = Date.now().toString(36);
  const name = { ar: "فستان بلونين", en: `Two-colour dress ${run}` };
  const categoryId = await makeCategory(page, "فساتين باللون", `Coloured dresses ${run}`, false);
  let productId: number | undefined;

  try {
    const colors = (await read<Lookup[]>(page, "/lookups/colors")).filter((c) => c.isActive);
    const sizes = (await read<Lookup[]>(page, "/lookups/sizes")).filter(
      (s) => s.isActive && s.group === "Clothing" && ["S", "M", "L"].includes(s.code ?? ""),
    );
    expect(colors.length).toBeGreaterThanOrEqual(2);
    expect(sizes).toHaveLength(3);
    const [black, rose] = colors as [Lookup, Lookup];
    const size = (code: string) => {
      const found = sizes.find((s) => s.code === code);
      if (!found) throw new Error(`No size ${code}`);
      return found.id;
    };

    // Black: S and M sold out, L with 6. Rose: S and M with 8, L with 6 (threshold 5: none of them low).
    productId = await makeProduct(page, categoryId, name, { stock: 0, picture: true });
    const { rowVersion } = await read<ProductView>(page, `/products/${productId}`);
    const stock = (colorId: number, code: string, stockQuantity: number) => ({
      colorId,
      sizeId: size(code),
      sku: null,
      stockQuantity,
      isActive: true,
    });
    const saved = await api(page, "PUT", `/products/${productId}/variants`, {
      rowVersion,
      colorIds: [black.id, rose.id],
      sizeIds: sizes.map((s) => s.id),
      rows: [
        stock(black.id, "S", 0),
        stock(black.id, "M", 0),
        stock(black.id, "L", 6),
        stock(rose.id, "S", 8),
        stock(rose.id, "M", 8),
        stock(rose.id, "L", 6),
      ],
    });
    expect(saved.ok(), `variants: ${await saved.text()}`).toBe(true);
    const published = await api(page, "POST", `/products/${productId}/publish`);
    expect(published.ok(), await published.text()).toBe(true);
    const { slug } = await read<CategoryView>(page, `/categories/${categoryId}`);

    await test.step("Arabic desktop: from the category card to the product page", async () => {
      await inStore(page, `${storefront}/ar/c/${slug}`, async () => {
        await expect(page.getByRole("link", { name: name.ar }).first()).toBeVisible({
          timeout: 2000,
        });
      });
      await page.getByRole("link", { name: name.ar }).first().click();
      await expect(page.getByRole("heading", { level: 1, name: name.ar })).toBeVisible();
    });

    await test.step("a sold-out size stays in place, disabled and named", async () => {
      await page.getByRole("radio", { name: black.nameAr }).check();
      await expect(page.getByRole("radio", { name: "M, غير متوفر بهذا اللون" })).toBeDisabled();
      await expect(page.getByRole("radio", { name: "M, غير متوفر بهذا اللون" })).toBeVisible();
    });

    await test.step("Add without a size asks for one", async () => {
      await page.getByRole("radio", { name: rose.nameAr }).check();
      await page.getByRole("button", { name: "أضيفي إلى الحقيبة" }).click();
      await expect(page.getByRole("alert").filter({ hasText: "اختاري المقاس" })).toBeVisible();
    });

    await test.step("Rose L goes in the bag after approval", async () => {
      await page.getByRole("radio", { name: "L", exact: true }).check();
      await expect(page).toHaveURL(new RegExp(`color=${rose.id}&size=L`));
      await page.getByRole("button", { name: "أضيفي إلى الحقيبة" }).click();
      await expect(bagCount(page)).toHaveText("الحقيبة ١");
    });

    await test.step("a reload keeps the colour and size", async () => {
      await page.reload();
      await expect(page.getByRole("radio", { name: rose.nameAr })).toBeChecked();
      await expect(page.getByRole("radio", { name: "L", exact: true })).toBeChecked();
      await expect(bagCount(page)).toHaveText("الحقيبة ١");
    });

    await test.step("the server refuses a line beyond the stock and the bag stays", async () => {
      await setQuantity(page, 3);
      await page.getByRole("button", { name: "أضيفي إلى الحقيبة" }).click();
      await expect(bagCount(page)).toHaveText("الحقيبة ٤");
      // 4 in the line, 6 in stock, 3 more: the stepper allows it, the server does not.
      await page.getByRole("button", { name: "أضيفي إلى الحقيبة" }).click();
      await expect(page.getByText("لا تتوفر هذه الكمية الآن. جرّبي كمية أقل")).toBeVisible();
      await expect(bagCount(page)).toHaveText("الحقيبة ٤");
    });

    await test.step("Arabic mobile adds a shared link's choice", async () => {
      const context = await browser.newContext({ ...devices["Pixel 7"], colorScheme: "light" });
      try {
        const mobile = await context.newPage();
        const path = new URL(page.url()).pathname;
        await mobile.goto(`${storefront}${path}?color=${rose.id}&size=S`);
        await expect(mobile.getByRole("radio", { name: "S", exact: true })).toBeChecked();
        await mobile.getByRole("button", { name: "أضيفي إلى الحقيبة" }).click();
        await expect(bagCount(mobile)).toHaveText("الحقيبة ١");
      } finally {
        await context.close();
      }
    });
  } finally {
    if (productId) expect((await api(page, "DELETE", `/products/${productId}`)).ok()).toBe(true);
    expect((await api(page, "DELETE", `/categories/${categoryId}`)).ok()).toBe(true);
  }
});
