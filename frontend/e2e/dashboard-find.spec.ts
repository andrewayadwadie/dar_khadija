import { expect, test } from "@playwright/test";
import { newPhone, registerCustomer } from "./support/customer";
import { dashboardUrl, signIn } from "./support/dashboard";
import { fillBag, openShop, orderBag, saveAddress } from "./support/orders";

test.use({ baseURL: dashboardUrl });

test("finds orders, customers and products without sending the search in any address", async ({
  page,
  browser,
}) => {
  test.setTimeout(120_000);
  const name = "نادرة الشافعي";
  const phone = newPhone();
  const product = "عباية اللافندر";
  const shop = await openShop(browser, { [product]: 490 });
  const customer = await browser.newContext();
  try {
    await registerCustomer(customer, phone, name);
    await saveAddress(customer, "المنزل");
    await fillBag(customer, [[shop.piece(product), 1]]);
    const number = await orderBag(customer);
    await signIn(page);
    const urls: string[] = [];
    page.on("request", (request) =>
      urls.push(decodeURIComponent(request.url().replaceAll("+", " "))),
    );
    const main = page.getByRole("main");
    const search = async (text: string) => {
      const field = page.getByRole("searchbox", { name: "بحث في لوحة التحكم" });
      await field.fill(text);
      await field.press("Enter");
      await expect(page).toHaveURL("/ar/search");
      await expect(main.getByText(text, { exact: true }).first()).toBeVisible();
      await expect(main.locator('table[aria-busy="false"]')).toHaveCount(3);
    };
    for (const width of [1440, 390]) {
      await page.setViewportSize({ width, height: 844 });
      await page.goto("/ar");
      if (width === 390)
        await page.getByRole("banner").getByRole("link", { name: "بحث في لوحة التحكم" }).click();
      await search("0" + phone);
      await expect(main.getByRole("link", { name: number })).toBeVisible();
      await expect(main.getByRole("link", { name, exact: true }).first()).toHaveAttribute(
        "href",
        /\/ar\/customers\/\d+$/,
      );
      await search(name);
      await expect(main.getByRole("link", { name: number })).toBeVisible();
      await search(number);
      await expect(main.getByRole("link", { name: number })).toHaveAttribute(
        "href",
        /\/ar\/orders\/\d+$/,
      );
      await search(product);
      await expect(main.getByRole("link", { name: product }).first()).toHaveAttribute(
        "href",
        /\/ar\/catalog\/products\/\d+\/edit$/,
      );
      await page.reload();
      await expect(main.getByText(/اكتبي في مربع البحث/)).toBeVisible();
      await expect(page.getByRole("searchbox", { name: "بحث في لوحة التحكم" })).toHaveValue("");
    }
    for (const text of [phone, name, number, product])
      expect(urls.filter((url) => url.includes(text))).toEqual([]);
  } finally {
    await customer.close();
    await shop.close();
  }
});
