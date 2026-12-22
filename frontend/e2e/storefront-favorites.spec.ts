import { devices, expect, type Page, test } from "@playwright/test";
import type { components } from "../packages/api-client/src/schema";
import { api, makeCategory, makeProduct, read } from "./support/catalog";
import { dashboardUrl, signIn } from "./support/dashboard";
import { inStore } from "./support/storefront";

type Product = components["schemas"]["ProductView"];
type Category = components["schemas"]["CategoryView"];
type Lookup = { id: number; isActive: boolean; group?: string; code?: string };

const storefront = process.env.HOME_STOREFRONT_URL ?? "http://localhost:3000";
const names = { dress: "فستان المفضلة", scarf: "وشاح المفضلة", bag: "حقيبة المفضلة" };

const card = (page: Page, name: string) =>
  page.getByRole("article").filter({ has: page.getByRole("link", { name, exact: true }) });
const count = (page: Page, kind: "المفضلة" | "الحقيبة") =>
  page.getByRole("banner").getByRole("link", { name: new RegExp(`^${kind}`) });

test.use({ baseURL: dashboardUrl });

for (const device of ["Desktop Chrome", "Pixel 7"] as const) {
  test(`a guest keeps, moves and removes favourites on ${device} (US2)`, async ({
    browser,
    page: owner,
  }) => {
    test.slow();
    await signIn(owner);
    const run = Date.now().toString(36);
    const categoryId = await makeCategory(owner, "رف المفضلة", `Favourites shelf ${run}`, false);
    const ids: number[] = [];
    const guest = await browser.newContext({ ...devices[device], colorScheme: "light" });

    try {
      const dress = await makeProduct(
        owner,
        categoryId,
        { ar: names.dress, en: `Favourite dress ${run}` },
        { stock: 0, picture: true },
      );
      ids.push(dress);
      const { rowVersion } = await read<Product>(owner, `/products/${dress}`);
      const sizes = (await read<Lookup[]>(owner, "/lookups/sizes")).filter(
        (size) =>
          size.isActive && size.group === "Clothing" && ["S", "M"].includes(size.code ?? ""),
      );
      expect(sizes).toHaveLength(2);
      const matrix = await api(owner, "PUT", `/products/${dress}/variants`, {
        rowVersion,
        colorIds: [],
        sizeIds: sizes.map((size) => size.id),
        rows: sizes.map((size) => ({
          colorId: null,
          sizeId: size.id,
          sku: null,
          stockQuantity: 20,
          isActive: true,
        })),
      });
      expect(matrix.ok(), await matrix.text()).toBe(true);
      expect((await api(owner, "POST", `/products/${dress}/publish`)).ok()).toBe(true);
      for (const [key, name] of [
        ["scarf", names.scarf],
        ["bag", names.bag],
      ] as const) {
        ids.push(
          await makeProduct(
            owner,
            categoryId,
            { ar: name, en: `Favourite ${key} ${run}` },
            {
              stock: 20,
              picture: true,
              publish: true,
            },
          ),
        );
      }
      const soldOut = await read<Product>(owner, `/products/${ids[2]}`);
      const { slug } = await read<Category>(owner, `/categories/${categoryId}`);
      const page = await guest.newPage();

      await test.step("save three items from a category", async () => {
        await inStore(page, `${storefront}/ar/c/${slug}`, async () => {
          await expect(card(page, names.bag)).toBeVisible({ timeout: 2000 });
        });
        for (const name of Object.values(names)) {
          const saved = page.waitForResponse(
            (answer) =>
              answer.request().method() === "PUT" &&
              /\/api\/v1\/favorites\/\d+$/.test(answer.url()),
          );
          await card(page, name)
            .getByRole("button", { name: new RegExp(`${name}.*مفضلة`) })
            .click();
          expect((await saved).status()).toBe(204);
        }
      });

      await test.step("the list is newest first and shows that the last piece has sold out", async () => {
        const [variant] = soldOut.variants;
        if (!variant) throw new Error("The bag has no variant");
        expect(
          (
            await api(owner, "POST", `/variants/${variant.id}/stock-adjust`, {
              change: -20,
              reason: "Correction",
              note: null,
            })
          ).ok(),
        ).toBe(true);
        if (device === "Pixel 7")
          await page.getByRole("button", { name: "القائمة", exact: true }).click();
        const favourites = page.getByRole("link", { name: "المفضلة ٣", exact: true });
        await favourites.click();
        await expect(page).toHaveURL(`${storefront}/ar/favorites`);
        const list = page.getByRole("list", { name: "مفضلتكِ" });
        await expect(list.getByRole("heading", { level: 2 })).toHaveText([
          names.bag,
          names.scarf,
          names.dress,
        ]);
        await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
        await expect(card(page, names.bag).getByText("نفدت الكمية")).toBeVisible();
        await expect(card(page, names.bag).getByRole("link", { name: "نبّهيني" })).toHaveAttribute(
          "href",
          `/ar/p/${soldOut.slug}`,
        );
      });

      await test.step("pick a size and move the dress into the bag", async () => {
        const item = card(page, names.dress);
        await item.hover();
        await item.getByRole("button", { name: "انقلي إلى الحقيبة" }).click();
        const picker = page.getByRole("dialog");
        await picker.getByRole("radio", { name: "M", exact: true }).check();
        await picker.getByRole("button", { name: "أضيفي", exact: true }).click();
        await expect(item).toHaveCount(0);
        await expect(count(page, "الحقيبة")).toHaveAccessibleName("الحقيبة ١");
        if (device === "Desktop Chrome")
          await expect(count(page, "المفضلة")).toHaveAccessibleName("المفضلة ٢");
      });

      await test.step("un-heart the scarf and keep the sold-out favourite after a reload", async () => {
        const item = card(page, names.scarf);
        await item.getByRole("button", { name: new RegExp(`${names.scarf}.*مفضلة`) }).click();
        await expect(item).toHaveCount(0);
        if (device === "Desktop Chrome")
          await expect(count(page, "المفضلة")).toHaveAccessibleName("المفضلة ١");
        await page.reload();
        await expect(page.getByRole("list", { name: "مفضلتكِ" }).getByRole("heading")).toHaveText([
          names.bag,
        ]);
        await expect(count(page, "الحقيبة")).toHaveAccessibleName("الحقيبة ١");
      });
    } finally {
      await guest.close();
      for (const id of ids) expect((await api(owner, "DELETE", `/products/${id}`)).ok()).toBe(true);
      expect((await api(owner, "DELETE", `/categories/${categoryId}`)).ok()).toBe(true);
    }
  });
}
