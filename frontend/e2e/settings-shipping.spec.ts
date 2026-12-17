import { expect, type Page, test } from "@playwright/test";
import { expectAccessible, expectToFitEveryWidth, toast } from "./support/admins";
import { dashboardUrl, signIn } from "./support/dashboard";

/** On the real API, so each test sets every value it reads. */
const shippingPage = `${dashboardUrl}/ar/settings/store/shipping`;

const row = (page: Page, name: string) => page.getByRole("group", { name, exact: true });
const saveButton = (page: Page) => page.getByRole("button", { name: "حفظ التغييرات" });
const fee = (page: Page, name: string) => page.getByLabel(`سعر الشحن إلى ${name} بالجنيه`);
const shortest = (page: Page, name: string) => page.getByLabel(`أقل مدة توصيل إلى ${name} بالأيام`);
const longest = (page: Page, name: string) => page.getByLabel(`أطول مدة توصيل إلى ${name} بالأيام`);
const delivery = (page: Page, name: string) => row(page, name).getByRole("switch");

interface PublicGovernorate {
  name: string;
  shippingFee: number;
  deliveryDaysMin: number;
  deliveryDaysMax: number;
}

/** What checkout will offer, through the dashboard's own path to the API. */
async function publicList(page: Page) {
  const response = await page.request.get(`${dashboardUrl}/api/v1/governorates?lang=ar`);
  expect(response.ok()).toBe(true);
  return (await response.json()) as PublicGovernorate[];
}

async function save(page: Page) {
  await saveButton(page).click();
  await expect(toast(page, "تم حفظ التغييرات.")).toBeVisible();
  await expect(saveButton(page)).toBeDisabled();
}

/** Stops a governorate and clears its fee and days, whatever it had. */
async function stop(page: Page, name: string) {
  await delivery(page, name).uncheck();
  for (const field of [fee(page, name), shortest(page, name), longest(page, name)]) {
    await field.fill("");
  }
}

async function open(page: Page) {
  await page.goto(shippingPage);
  await expect(row(page, "القاهرة")).toBeVisible();
}

test.beforeEach(async ({ page }) => {
  test.slow();
  await signIn(page);
  await open(page);
});

test("a governorate without a fee and days cannot be made available", async ({ page }) => {
  // Saved stopped first, so that making it available is a change even when an earlier run did it.
  await stop(page, "القاهرة");
  if (await saveButton(page).isEnabled()) await save(page);

  await delivery(page, "القاهرة").click();

  await expect(delivery(page, "القاهرة")).not.toBeChecked();
  await expect(row(page, "القاهرة")).toContainText(
    "لا يمكن إتاحة المحافظة قبل كتابة سعر الشحن ومدة التوصيل.",
  );
  await expect(fee(page, "القاهرة")).toBeFocused();
  await expect(fee(page, "القاهرة")).toHaveAttribute("aria-invalid", "true");

  // A fee of zero is a fee: free delivery.
  await fee(page, "القاهرة").fill("٠");
  await shortest(page, "القاهرة").fill("١");
  await longest(page, "القاهرة").fill("٢");
  await delivery(page, "القاهرة").check();
  await expect(row(page, "القاهرة")).not.toContainText("لا يمكن إتاحة");
  await save(page);

  const cairo = (await publicList(page)).find(({ name }) => name === "القاهرة");
  expect(cairo).toEqual(
    expect.objectContaining({ shippingFee: 0, deliveryDaysMin: 1, deliveryDaysMax: 2 }),
  );
});

test("one fee for several governorates, and only available ones are public", async ({ page }) => {
  const chosen = ["الجيزة", "الإسكندرية", "القليوبية"];
  await stop(page, "الدقهلية");
  for (const name of chosen) {
    await row(page, name)
      .getByRole("checkbox", { name: `اختيار ${name}` })
      .check();
  }
  const shared = page.getByRole("group", { name: "٣ محافظات محددة" });
  await shared.getByLabel("سعر شحن موحّد (ج.م)").fill("٦٥");
  await shared.getByLabel("أقل مدة (أيام)").fill("2");
  await shared.getByLabel("أطول مدة (أيام)").fill("4");
  await shared.getByRole("button", { name: "تطبيق على المحددة" }).click();

  await expect(shared).toBeHidden();
  for (const name of chosen) {
    await expect(fee(page, name)).toHaveValue("٦٥");
    await expect(longest(page, name)).toHaveValue("4");
    await delivery(page, name).check();
  }
  await save(page);

  const shown = await publicList(page);
  for (const name of chosen) {
    expect(shown.find((governorate) => governorate.name === name)).toEqual(
      expect.objectContaining({ shippingFee: 65, deliveryDaysMin: 2, deliveryDaysMax: 4 }),
    );
  }
  expect(shown.map(({ name }) => name)).not.toContain("الدقهلية");
  // In the order of the tab.
  const order = shown.map(({ name }) => name).filter((name) => chosen.includes(name));
  expect(order).toEqual(chosen);
});

test("the thresholds are saved, in Arabic or Latin digits", async ({ page }) => {
  const lowStock = page.getByLabel("حد تنبيه «آخر القطع»");
  const freeShipping = page.getByLabel("حد الشحن المجاني (ج.م)");

  await lowStock.fill("٥١");
  await saveButton(page).click();
  await expect(lowStock).toHaveAccessibleDescription("اكتبي رقماً صحيحاً من ١ إلى ٥٠.");

  await lowStock.fill("٧");
  await freeShipping.fill("1500");
  await save(page);
  await page.reload();

  await expect(lowStock).toHaveValue("٧");
  await expect(freeShipping).toHaveValue("١٥٠٠");
  const settings = await page.request.get(`${dashboardUrl}/api/v1/settings/public`);
  expect(await settings.json()).toEqual(
    expect.objectContaining({ lowStockThreshold: 7, freeShippingThreshold: 1500 }),
  );
});

test("filters, search and the rest of the list", async ({ page }) => {
  const rows = page.getByRole("list", { name: "المحافظات وأسعار الشحن" }).getByRole("listitem");
  await expect(rows).toHaveCount(10);

  await page.getByRole("button", { name: "عرض باقي المحافظات (١٧)" }).click();
  await expect(rows).toHaveCount(27);

  await page.getByRole("searchbox", { name: "بحث عن محافظة" }).fill("اسوان");
  await expect(rows).toHaveCount(1);
  await expect(row(page, "أسوان")).toBeVisible();

  await page.getByRole("searchbox", { name: "بحث عن محافظة" }).fill("");
  await page.getByRole("radio", { name: /^متوقفة/ }).check();
  for (const each of await rows.all()) await expect(each.getByRole("switch")).not.toBeChecked();
});

for (const colorScheme of ["light", "dark"] as const) {
  test(`is accessible and fits every width, ${colorScheme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
    await open(page);
    await stop(page, "الجيزة");
    await delivery(page, "الجيزة").click(); // Shows the reason in the row.
    await row(page, "الإسكندرية").getByRole("checkbox").check(); // Shows the shared fee.

    await expectAccessible(page);
    await expectToFitEveryWidth(page);
    await page.setViewportSize({ width: 390, height: 844 });
    await expectAccessible(page);
  });
}
