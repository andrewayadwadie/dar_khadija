import { expect, test } from "@playwright/test";
import type { components } from "../packages/api-client/src/schema";
import { formatMoney } from "../packages/i18n/src/formatters";
import { api, read } from "./support/catalog";
import { putCode } from "./support/coupons";
import { CODE, NEXT_CODE, newPhone, registerCustomer, storefront } from "./support/customer";
import { dashboardUrl, signIn } from "./support/dashboard";
import { emailsWith } from "./support/mailbox";
import { fillBag, openShop, orderBag, orderOf, saveAddress } from "./support/orders";

for (const locale of ["ar", "en"] as const) {
  test(`order updates in ${locale} arrive once and link to her order`, async ({
    browser,
    request,
  }) => {
    test.setTimeout(180_000);
    const shop = await openShop(browser, { فستان: 300 });
    const customer = await browser.newContext();
    const phone = newPhone();
    const admin = await browser.newPage({ baseURL: dashboardUrl });
    try {
      await signIn(admin);
      await registerCustomer(customer, phone, "سلمى أحمد");
      await saveAddress(customer, "المنزل");
      const ar = locale === "ar";
      let orderLink = "";
      for (const cancel of [false, true]) {
        await fillBag(customer, [[shop.piece("فستان"), 1]]);
        if (!cancel) await putCode(customer, await shop.makeCoupon());
        const number = await orderBag(customer, locale);
        const found = await api(admin, "POST", "/orders/search", { q: number });
        const { items } = (await found.json()) as components["schemas"]["PagedListOfAdminOrderRow"];
        const path = `/orders/${items[0]?.id}`;
        await admin.goto(`/${locale}${path}`);
        const link = `${storefront}/${locale}/account/orders/${number}`;
        const messages = async () =>
          (await emailsWith(request, number)).filter(
            (mail) => mail.HTML.includes(phone) || mail.Text.includes(phone),
          );
        async function received(template: string, count: number, words: string) {
          // Wait before moving on. A newer step would make a waiting message outdated.
          await expect.poll(async () => (await messages()).length, { timeout: 30000 }).toBe(count);
          const matching = (await messages()).filter(
            (mail) => mail.HTML.includes(template) || mail.Text.includes(template),
          );
          expect(matching).toHaveLength(1);
          const text = `${matching[0]?.HTML} ${matching[0]?.Text}`;
          expect(text).toContain(link);
          expect(text).toContain(words);
          await expect(admin.getByText(ar ? "أُرسلت" : "Sent", { exact: true })).toHaveCount(count, {
            timeout: 12000,
          });
          return text;
        }
        const first = await received(
          cancel ? "dk_order_placed" : "dk_order_placed_coupon",
          1,
          ar ? "وصلنا طلبكِ" : "We received your order",
        );
        if (!cancel) {
          const order = await orderOf(customer, number);
          expect(first).toContain(formatMoney(order.amountToCollect, locale));
          expect(first).toContain(formatMoney(60, locale));
          orderLink = first.match(/href="([^"]+\/account\/orders\/[^"]+)"/)?.[1] ?? "";
          expect(orderLink).toBe(link);
        }
        const steps = cancel
          ? [["Cancelled", "أُلغي طلبكِ", "is cancelled"] as const]
          : ([
              ["Confirmed", "أكدنا طلبكِ", "is confirmed"],
              ["Preparing", "", ""],
              ["Shipped", "خرج طلبكِ", "is out for delivery"],
              ["Delivered", "تم توصيل طلبكِ", "was delivered"],
            ] as const);
        let count = 1;
        for (const [status, arabic, english] of steps) {
          const { version } = await read<components["schemas"]["AdminOrderView"]>(admin, path);
          const moved = await api(admin, "PATCH", path + "/status", {
            status,
            version,
            cancelReason: cancel ? "CustomerAsked" : undefined,
          });
          expect(moved.ok(), await moved.text()).toBe(true);
          await admin.reload();
          if (status !== "Preparing")
            await received("dk_order_" + status.toLowerCase(), ++count, ar ? arabic : english);
        }
        expect(await messages()).toHaveLength(count);
      }
      // Follow the link from the email in a browser that has never signed in.
      const guest = await browser.newPage();
      try {
        await guest.goto(orderLink);
        const login = new URL(guest.url());
        expect(login.pathname).toBe(`/${locale}/login`);
        expect(login.searchParams.get("returnTo")).toBe(new URL(orderLink).pathname);
        const mobile = guest.getByRole("textbox", { name: ar ? "رقم الموبايل" : "Mobile number" });
        const code = guest.getByRole("textbox", { name: ar ? "رمز التحقق" : "Verification code" });
        await mobile.fill(phone);
        await expect(async () => {
          if (await mobile.isVisible())
            await guest.getByRole("button", { name: ar ? "أرسلي الرمز" : "Send code" }).click();
          await expect(code).toBeVisible({ timeout: 2000 });
        }).toPass(NEXT_CODE);
        await code.fill(CODE);
        await expect(guest).toHaveURL(orderLink);
        await expect(guest.locator('[aria-current="step"]')).toBeVisible();
      } finally {
        await guest.close();
      }
    } finally {
      await customer.close();
      await admin.close();
      await shop.close();
    }
  });
}
