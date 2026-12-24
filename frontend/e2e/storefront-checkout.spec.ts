import { type Browser, devices, expect, type Page, test } from "@playwright/test";
import { useCode } from "./support/coupons";
import { lists, newPhone, registerCustomer, storefront } from "./support/customer";
import { fillBag, openShop, orderBag, orderOf, saveAddress } from "./support/orders";

// The settings of the one shop belong to every test.
test.describe.configure({ mode: "default" });

const names = { dress: "فستان الطلب", scarf: "وشاح الطلب" };
let shop: Awaited<ReturnType<typeof openShop>>;

test.beforeAll(async ({ browser }) => {
  test.setTimeout(120_000);
  shop = await openShop(browser, { [names.dress]: 1200, [names.scarf]: 300 });
});
test.afterAll(async () => {
  await shop.close();
});

const press = (page: Page, button: string) =>
  page.getByRole("button", { name: button, exact: true }).click();
const placeButton = (page: Page) => page.getByRole("button", { name: "تأكيد الطلب" });
const bagIcon = (page: Page) => page.getByRole("banner").getByRole("link", { name: /^الحقيبة/ });
const thanks = (page: Page) => page.getByRole("heading", { level: 1, name: "شكراً لكِ، وصلنا طلبكِ" });
const amounts = (page: Page) =>
  page.getByRole("region", { name: "ملخص الطلب" }).getByRole("definition");
const removeCode = (page: Page, code: string) =>
  page.getByRole("main").getByRole("button", { name: `إزالة الكود ${code}` });
const field = (page: Page, name: string) => page.getByRole("textbox", { name, exact: true });
/** The number in the address of the confirmation, which is also on the page. */
async function placedNumber(page: Page) {
  await expect(page).toHaveURL(/\/ar\/checkout\/success\/DK-\d{6}-\w{4,}$/);
  const number = new URL(page.url()).pathname.split("/").at(-1) ?? "";
  await expect(page.getByText(number, { exact: true })).toBeVisible();
  return number;
}
/** A signed-in customer in a browser of her own. */
async function customer(browser: Browser, device: "Pixel 7" | "Desktop Chrome", name: string) {
  const context = await browser.newContext({
    ...devices[device],
    colorScheme: "light",
    baseURL: storefront,
  });
  await registerCustomer(context, newPhone(), name);
  return { context, page: await context.newPage() };
}

for (const device of ["Pixel 7", "Desktop Chrome"] as const) {
  test(`she orders from her bag with one press on ${device} (US1)`, async ({ browser }) => {
    test.setTimeout(120_000);
    const { context, page } = await customer(browser, device, "مريم أحمد");
    await saveAddress(context, "المنزل");
    await fillBag(context, [
      [shop.piece(names.dress), 2],
      [shop.piece(names.scarf), 1],
    ]);
    const before = (await shop.stock(names.dress)) ?? 0;

    await test.step("the drawer leads to the checkout", async () => {
      await page.goto(shop.piece(names.dress).path);
      await expect(bagIcon(page)).toHaveAccessibleName("الحقيبة ٣");
      await bagIcon(page).click();
      await page.getByRole("dialog").getByRole("link", { name: "إتمام الطلب" }).click();
      await expect(page.getByRole("heading", { level: 1, name: "إتمام الطلب" })).toBeVisible();
      await expect(page.getByRole("dialog")).toBeHidden();
    });

    await test.step("her address is chosen and the total has the delivery", async () => {
      await expect(page.getByRole("radio", { name: "المنزل" })).toBeChecked();
      await expect(amounts(page)).toHaveText(["٢٬٧٠٠ ج.م", "٥٠ ج.م", "٢٬٧٥٠ ج.م"]);
      await expect(page.getByText("يصلكِ خلال ١ إلى ٣ أيام")).toBeVisible();
      await expect(page.getByText("الدفع عند الاستلام", { exact: true })).toBeVisible();
      await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
    });

    let number = "";
    await test.step("one press places it", async () => {
      await placeButton(page).click();
      await expect(thanks(page)).toBeVisible();
      number = await placedNumber(page);
      await expect(bagIcon(page)).toHaveAccessibleName("الحقيبة");
      expect(await lists(context)).toMatchObject({ cart: [] });
      expect(await shop.stock(names.dress)).toBe(before - 2);
      expect(await orderOf(context, number)).toMatchObject({
        status: "Pending",
        itemsCount: 3,
        total: 2750,
        delivery: { recipientName: "مريم أحمد", governorate: "القاهرة" },
      });
    });

    await test.step("a reload shows the same, and back does not open the form", async () => {
      await page.reload();
      await expect(thanks(page)).toBeVisible();
      await expect(page.getByText(number, { exact: true })).toBeVisible();
      await page.goBack();
      await expect(page).not.toHaveURL(/\/checkout/);
    });
    await context.close();
  });
}

test("a new address and another recipient", async ({ browser }) => {
  test.setTimeout(120_000);
  const { context, page } = await customer(browser, "Pixel 7", "هدى سمير");
  await fillBag(context, [[shop.piece(names.scarf), 1]]);
  await page.goto("/ar/checkout");

  await test.step("without an address the form is open, and the total waits", async () => {
    await expect(field(page, "المدينة")).toBeVisible();
    await expect(amounts(page)).toHaveText(["٣٠٠ ج.م", "يُحسب بعد اختيار العنوان"]);
  });

  await test.step("she fills it in and it is saved", async () => {
    await page.getByRole("combobox", { name: "المحافظة" }).selectOption("الجيزة");
    await field(page, "المدينة").fill("الدقي");
    await field(page, "الشارع").fill("شارع التحرير");
    await field(page, "رقم العمارة أو الفيلا").fill("٧");
    await press(page, "استخدمي هذا العنوان");
    await expect(page.getByRole("radio", { name: "الدقي" })).toBeChecked();
    await expect(page.getByRole("radio", { name: "الدقي" })).toBeFocused();
    await expect(amounts(page)).toHaveText(["٣٠٠ ج.م", "٥٠ ج.م", "٣٥٠ ج.م"]);
  });

  await test.step("the parcel goes to someone else", async () => {
    await page.getByRole("checkbox", { name: "التوصيل إلى شخص آخر" }).check();
    await placeButton(page).click();
    await expect(field(page, "اسم من يستلم الطلب")).toBeFocused();
    await field(page, "اسم من يستلم الطلب").fill("سارة علي");
    await field(page, "رقم موبايل من يستلم الطلب").fill("01112345678");
    await field(page, "ملاحظة على الطلب (اختياري)").fill("بعد الخامسة مساءً");
    await placeButton(page).click();
    await expect(thanks(page)).toBeVisible();
    expect(await orderOf(context, await placedNumber(page))).toMatchObject({
      note: "بعد الخامسة مساءً",
      delivery: {
        recipientName: "سارة علي",
        recipientPhone: "+201112345678",
        governorate: "الجيزة",
        city: "الدقي",
      },
    });
  });

  await test.step("her account keeps the address and her own name", async () => {
    await page.goto("/ar/account/addresses");
    await expect(page.getByRole("heading", { name: "الدقي" })).toBeVisible();
    await page.goto("/ar/account");
    await expect(field(page, "الاسم الكامل")).toHaveValue("هدى سمير");
  });
  await context.close();
});

test("a price that an admin changes on the way is said before anything is ordered", async ({
  browser,
}) => {
  test.setTimeout(120_000);
  const { context, page } = await customer(browser, "Pixel 7", "نور خالد");
  await saveAddress(context, "المنزل");
  await fillBag(context, [[shop.piece(names.scarf), 1]]);
  await page.goto("/ar/checkout");
  await expect(amounts(page)).toHaveText(["٣٠٠ ج.م", "٥٠ ج.م", "٣٥٠ ج.م"]);

  await shop.change(names.scarf, { price: 320 });
  try {
    await placeButton(page).click();
    const message = page.locator("[data-checkout-message]");
    await expect(message).toContainText("تغيّر السعر قبل تأكيد الطلب");
    await expect(message).toBeFocused();
    await expect(amounts(page)).toHaveText(["٣٢٠ ج.م", "٥٠ ج.م", "٣٧٠ ج.م"]);
    await expect(page.getByText("تغيّر الإجمالي: ٣٧٠ ج.م بدلًا من ٣٥٠ ج.م")).toBeVisible();
    expect(await lists(context)).toMatchObject({ cart: [{ quantity: 1 }] });
    await placeButton(page).click();
    await expect(thanks(page)).toBeVisible();
    expect((await orderOf(context, await placedNumber(page))).total).toBe(370);
  } finally {
    await shop.change(names.scarf, { price: 300 });
  }
  await context.close();
});

for (const device of ["Pixel 7", "Desktop Chrome"] as const) {
  test(`her code goes with her from the bag to the order on ${device} (012, US3)`, async ({
    browser,
  }) => {
    test.setTimeout(120_000);
    const code = await shop.makeCoupon();
    const { context, page } = await customer(browser, device, "منى سعيد");
    await saveAddress(context, "المنزل");
    await fillBag(context, [
      [shop.piece(names.dress), 1],
      [shop.piece(names.scarf), 1],
    ]);
    const paid = ["١٬٥٠٠ ج.م", "−٣٠٠ ج.م", "٥٠ ج.م", "١٬٢٥٠ ج.م"];

    await test.step("applied in the bag, it is at the checkout", async () => {
      await page.goto(shop.piece(names.dress).path);
      await bagIcon(page).click();
      const drawer = page.getByRole("dialog");
      await drawer.getByRole("button", { name: "عندكِ كود خصم؟" }).click();
      await drawer.getByRole("textbox", { name: "كود الخصم" }).fill(code);
      await drawer.getByRole("button", { name: "تطبيق" }).click();
      await expect(drawer.getByText(`الخصم (${code})`)).toBeVisible();
      await drawer.getByRole("link", { name: "إتمام الطلب" }).click();
      await expect(amounts(page)).toHaveText(paid);
      await expect(removeCode(page, code)).toBeVisible();
    });

    await test.step("the confirmation and her order have the same amounts", async () => {
      await placeButton(page).click();
      await expect(thanks(page)).toBeVisible();
      const number = await placedNumber(page);
      await expect(amounts(page)).toHaveText(paid);
      await expect(page.getByText(`الخصم (${code})`)).toBeVisible();
      await page.getByRole("link", { name: "تتبّعي الطلب" }).click();
      await expect(page).toHaveURL(new RegExp(`/ar/account/orders/${number}$`));
      await expect(amounts(page)).toHaveText(paid);
      await expect(page.getByText(`الخصم (${code})`)).toBeVisible();
      expect(await orderOf(context, number)).toMatchObject({ discount: 300, couponCode: code });
    });
    await context.close();
  });
}

test("a code in the drawer over the checkout changes the total behind it (012, US3)", async ({
  browser,
}) => {
  test.setTimeout(120_000);
  const code = await shop.makeCoupon();
  const { context, page } = await customer(browser, "Desktop Chrome", "ريم عادل");
  await saveAddress(context, "المنزل");
  await fillBag(context, [[shop.piece(names.dress), 1]]);
  await page.goto("/ar/checkout");
  const full = ["١٬٢٠٠ ج.م", "٥٠ ج.م", "١٬٢٥٠ ج.م"];
  const discounted = ["١٬٢٠٠ ج.م", "−٢٤٠ ج.م", "٥٠ ج.م", "١٬٠١٠ ج.م"];
  await expect(amounts(page)).toHaveText(full);

  await test.step("applied in the drawer, it is in the total once the drawer is closed", async () => {
    await bagIcon(page).click();
    const drawer = page.getByRole("dialog");
    await drawer.getByRole("button", { name: "عندكِ كود خصم؟" }).click();
    await drawer.getByRole("textbox", { name: "كود الخصم" }).fill(code);
    await page.keyboard.press("Enter");
    await expect(drawer.getByText(`الخصم (${code})`)).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(drawer).toBeHidden();
    await expect(amounts(page)).toHaveText(discounted);
  });

  await test.step("she takes it out at the checkout and uses it again, with the keyboard", async () => {
    await removeCode(page, code).focus();
    await page.keyboard.press("Enter");
    await expect(amounts(page)).toHaveText(full);
    await expect(page.getByRole("button", { name: "عندكِ كود خصم؟" })).toBeFocused();
    await page.keyboard.press("Enter");
    await page.keyboard.type("WRONG-1");
    await page.keyboard.press("Enter");
    const box = page.getByRole("textbox", { name: "كود الخصم" });
    await expect(box).toHaveAccessibleDescription("الكود غير صالح");
    await expect(amounts(page)).toHaveText(full);
    await box.fill(code);
    await page.keyboard.press("Enter");
    await expect(amounts(page)).toHaveText(discounted);
  });
  await context.close();
});

test("a code that changes or ends while she is at the checkout is said before anything is ordered (012, US3)", async ({
  browser,
}) => {
  test.setTimeout(150_000);
  const message = (page: Page) => page.locator("[data-checkout-message]");
  const { context, page } = await customer(browser, "Pixel 7", "دينا فؤاد");
  await saveAddress(context, "المنزل");
  const both: Parameters<typeof fillBag>[1] = [
    [shop.piece(names.dress), 1],
    [shop.piece(names.scarf), 1],
  ];

  await test.step("a piece goes on sale, which the code leaves out", async () => {
    await fillBag(context, both);
    await useCode(context, await shop.makeCoupon({ excludeSaleItems: true }));
    await page.goto("/ar/checkout");
    await expect(amounts(page)).toHaveText(["١٬٥٠٠ ج.م", "−٣٠٠ ج.م", "٥٠ ج.م", "١٬٢٥٠ ج.م"]);
    await shop.change(names.scarf, { compareAtPrice: 400 });
    try {
      await placeButton(page).click();
      await expect(message(page)).toContainText("تغيّرت قيمة الخصم. راجعي الإجمالي");
      await expect(message(page)).toBeFocused();
      await expect(amounts(page)).toHaveText(["١٬٥٠٠ ج.م", "−٢٤٠ ج.م", "٥٠ ج.م", "١٬٣١٠ ج.م"]);
      await expect(page.getByText("تغيّر الخصم: ٢٤٠ ج.م بدلًا من ٣٠٠ ج.م")).toBeVisible();
      await placeButton(page).click();
      await expect(thanks(page)).toBeVisible();
      expect(await orderOf(context, await placedNumber(page))).toMatchObject({ total: 1310 });
    } finally {
      await shop.change(names.scarf, { compareAtPrice: null });
    }
  });

  await test.step("someone else uses the code for the last time", async () => {
    const code = await shop.makeCoupon({ usageLimit: 1 });
    await fillBag(context, both);
    await useCode(context, code);
    await page.goto("/ar/checkout");
    await expect(amounts(page)).toHaveText(["١٬٥٠٠ ج.م", "−٣٠٠ ج.م", "٥٠ ج.م", "١٬٢٥٠ ج.م"]);

    const other = await customer(browser, "Desktop Chrome", "سلمى نبيل");
    await saveAddress(other.context, "المنزل");
    await fillBag(other.context, [[shop.piece(names.scarf), 1]]);
    await useCode(other.context, code);
    await orderBag(other.context);
    await other.context.close();

    await placeButton(page).click();
    await expect(message(page)).toContainText(
      "انتهى عدد مرات استخدام الكود. راجعي الإجمالي ثم أكّدي مرة أخرى.",
    );
    await expect(message(page)).toBeFocused();
    await expect(amounts(page)).toHaveText(["١٬٥٠٠ ج.م", "٥٠ ج.م", "١٬٥٥٠ ج.م"]);
    await expect(removeCode(page, code)).toBeVisible();
    await placeButton(page).click();
    await expect(thanks(page)).toBeVisible();
    expect(await orderOf(context, await placedNumber(page))).toMatchObject({
      discount: 0,
      couponCode: null,
      total: 1550,
    });
  });
  await context.close();
});

test("Buy now, back, and again gives one piece", async ({ browser }) => {
  const { context, page } = await customer(browser, "Pixel 7", "ليلى حسن");
  await page.goto(shop.piece(names.dress).path);
  for (let visit = 0; visit < 2; visit++) {
    await press(page, "اشتري الآن");
    await expect(page).toHaveURL(/\/ar\/checkout$/);
    await expect(page.getByRole("heading", { level: 1, name: "إتمام الطلب" })).toBeVisible();
    expect(await lists(context)).toMatchObject({
      cart: [{ variantId: shop.piece(names.dress).variantId, quantity: 1 }],
    });
    await page.goBack();
    await expect(page.getByRole("heading", { level: 1, name: names.dress })).toBeVisible();
  }
  await context.close();
});

test("a guest is asked to sign in before the checkout, and comes back to it", async ({ page }) => {
  await page.goto(`${storefront}/ar/checkout`);
  await expect(page).toHaveURL(/\/ar\/login\?returnTo=%2Far%2Fcheckout$/);
});
