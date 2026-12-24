import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import { expect, it, vi } from "vitest";
import ar from "../../../../packages/i18n/src/messages/ar.json";
import en from "../../../../packages/i18n/src/messages/en.json";
import { fakeCoupon } from "@/lib/shop/fakeShopApi";
import type { CartCoupon, CouponProblem, CouponRefusal } from "@/lib/shop/shopStore";
import { CouponField } from "./CouponField";

const onApply = vi.fn<(code: string) => Promise<CouponRefusal | undefined>>();
const onRemove = vi.fn<() => Promise<boolean>>();

function show(
  props: { coupon?: CartCoupon | null; busy?: boolean } = {},
  locale: "ar" | "en" = "en",
) {
  onApply.mockReset().mockResolvedValue(undefined);
  onRemove.mockReset().mockResolvedValue(true);
  const field = (now: typeof props) => (
    <NextIntlClientProvider
      locale={locale}
      messages={locale === "ar" ? ar : en}
      timeZone="Africa/Cairo"
    >
      <CouponField
        coupon={null}
        busy={false}
        onApply={onApply}
        onRemove={onRemove}
        locale={locale}
        {...now}
      />
    </NextIntlClientProvider>
  );
  const { rerender } = render(field(props));
  return Object.assign(userEvent.setup(), {
    update: (now: typeof props) => rerender(field(now)),
  });
}

const opener = () => screen.getByRole("button", { name: "Have a discount code?" });
const input = () => screen.getByRole("textbox", { name: "Discount code" });
const apply = () => screen.getByRole("button", { name: "Apply" });
const said = () => screen.getByRole("status");

it("is one text button until she opens it, and then she can type at once", async () => {
  const user = show();
  expect(screen.queryByRole("textbox")).toBeNull();
  await user.click(opener());
  expect(input()).toHaveFocus();
  // Codes are typed from left to right, also in Arabic.
  expect(input()).toHaveAttribute("dir", "ltr");
  expect(screen.queryByRole("button", { name: "Have a discount code?" })).toBeNull();
});

it.each(["Enter", "Apply"])("sends what she typed once (%s)", async (how) => {
  const user = show();
  let answer: (refusal: undefined) => void = () => {};
  onApply.mockReturnValue(new Promise((resolve) => (answer = resolve)));
  await user.click(opener());
  await user.type(input(), " eid20 ");
  if (how === "Enter") await user.keyboard("{Enter}");
  else await user.click(apply());
  // The bag is changing now.
  user.update({ busy: true });
  await user.click(apply());
  await user.type(input(), "{Enter}");
  expect(onApply).toHaveBeenCalledExactlyOnceWith(" eid20 ");
  expect(apply()).toHaveAttribute("aria-busy", "true");
  await act(async () => answer(undefined));
});

it("sends nothing while a quantity is being saved, or without a code", async () => {
  const user = show();
  await user.click(opener());
  await user.click(apply());
  expect(input()).toHaveFocus();
  await user.type(input(), "EID20");
  user.update({ busy: true });
  await user.click(apply());
  expect(onApply).not.toHaveBeenCalled();
});

it("shows a refusal under the field, says it, and keeps what she typed", async () => {
  const user = show();
  onApply.mockResolvedValue({ problem: "COUPON_INVALID" });
  await user.click(opener());
  await user.type(input(), "WRONG{Enter}");
  await waitFor(() => expect(input()).toBeInvalid());
  expect(input()).toHaveAccessibleDescription("This code isn't valid");
  expect(said()).toHaveTextContent("This code isn't valid");
  expect(input()).toHaveValue("WRONG");
  expect(input()).toHaveFocus();

  // The same answer again is said again: the region gets a new text, not the one it has.
  const first = said().firstElementChild;
  await user.keyboard("{Enter}");
  await waitFor(() => expect(said().firstElementChild).not.toBe(first));
  expect(said()).toHaveTextContent("This code isn't valid");

  // The bag is read again whenever she comes back to the page.
  user.update({});
  expect(input()).toHaveValue("WRONG");
});

it("becomes a chip with the public title, says so and takes the focus along", async () => {
  const user = show();
  await user.click(opener());
  await user.type(input(), "eid20{Enter}");
  user.update({ coupon: fakeCoupon({ title: "Eid offer" }) });
  expect(screen.queryByRole("textbox")).toBeNull();
  expect(screen.getByText("EID20")).toHaveAttribute("dir", "ltr");
  expect(screen.getByText("Eid offer")).toBeVisible();
  expect(said()).toHaveTextContent("Code EID20 is applied");
  expect(screen.getByText("EID20").closest("[tabindex='-1']")).toHaveFocus();
  expect(screen.queryByText("Checked at checkout")).toBeNull();
});

it("removes the code, says so and offers the field again", async () => {
  const user = show({ coupon: fakeCoupon() });
  await user.click(screen.getByRole("button", { name: "Remove code EID20" }));
  expect(onRemove).toHaveBeenCalledOnce();
  user.update({ coupon: null });
  expect(opener()).toHaveFocus();
  await waitFor(() => expect(said()).toHaveTextContent("Code EID20 was removed"));

  // The next field is empty.
  await user.click(opener());
  expect(input()).toHaveValue("");
});

it("leaves the focus alone when the code goes away without her", async () => {
  const user = show({ coupon: fakeCoupon() });
  user.update({ coupon: null });
  expect(opener()).not.toHaveFocus();
});

it("keeps the chip and the focus when the code could not be removed", async () => {
  const user = show({ coupon: fakeCoupon() });
  onRemove.mockResolvedValue(false);
  const remove = screen.getByRole("button", { name: "Remove code EID20" });
  await user.click(remove);
  expect(remove).toHaveFocus();
  expect(said()).toHaveTextContent("Code EID20 is applied");
});

it("keeps a waiting code and says what is missing, as a hint and not as an error", async () => {
  const user = show({ coupon: fakeCoupon() });
  user.update({
    coupon: fakeCoupon({ status: "WAITING", problem: "COUPON_MIN_SUBTOTAL", remaining: 100 }),
  });
  expect(screen.getByText("EID20")).toBeVisible();
  expect(said()).toHaveTextContent("Add 100 EGP to use this code");
  expect(said()).toBeVisible();
  expect(said()).toHaveClass("text-warning");
  user.update({ coupon: fakeCoupon() });
  expect(said()).toHaveTextContent("Code EID20 is applied");
  expect(said()).toHaveClass("sr-only");
});

it("tells a guest that rules about her are checked later, but not while the code waits", () => {
  const user = show({ coupon: fakeCoupon({ checkedAtCheckout: true }) }, "ar");
  expect(screen.getByText("سيتم التأكد عند إتمام الطلب")).toBeVisible();
  user.update({
    coupon: fakeCoupon({ checkedAtCheckout: true, status: "WAITING", problem: "COUPON_EXPIRED" }),
  });
  expect(screen.queryByText("سيتم التأكد عند إتمام الطلب")).toBeNull();
  expect(said()).toHaveTextContent("انتهت صلاحية الكود");
});

/** SC-004: a new reason without its texts does not compile here either. */
const reasons: Record<CouponProblem | "RATE_LIMITED" | "failed", [ar: string, en: string]> = {
  COUPON_INVALID: ["الكود غير صالح", "This code isn't valid"],
  COUPON_NOT_STARTED: ["الكود لم يبدأ بعد", "This code hasn't started yet"],
  COUPON_EXPIRED: ["انتهت صلاحية الكود", "This code has expired"],
  COUPON_USED_UP: ["انتهى عدد مرات استخدام الكود", "This code has been fully used"],
  COUPON_NOT_APPLICABLE: [
    "الكود لا ينطبق على المنتجات في حقيبتكِ",
    "This code doesn't apply to items in your bag",
  ],
  COUPON_MIN_SUBTOTAL: ["أضيفي ٣ ج.م لاستخدام الكود", "Add 3 EGP to use this code"],
  COUPON_MIN_ITEMS: ["أضيفي ٣ قطع لاستخدام الكود", "Add 3 more pieces to use this code"],
  COUPON_DELIVERY_FREE: ["الشحن مجاني بالفعل", "Shipping is already free"],
  COUPON_NOT_FOR_YOU: ["الكود غير متاح لحسابكِ", "This code isn't available for your account"],
  COUPON_FIRST_ORDER_ONLY: ["الكود لأول طلب فقط", "This code is for first orders only"],
  COUPON_CUSTOMER_LIMIT: [
    "استخدمتِ هذا العرض بالعدد المسموح",
    "You've used this offer as often as allowed",
  ],
  RATE_LIMITED: [
    "محاولات كثيرة. انتظري قليلًا ثم حاولي مرة أخرى.",
    "Too many tries. Wait a little, then try again.",
  ],
  // No connection, or an answer that has no words of its own.
  failed: ["تعذّر حفظ التغيير. حاولي مرة أخرى", "Could not save the change. Try again"],
};

it.each(
  Object.entries(reasons).flatMap(([problem, [arabic, english]]) => [
    [problem, "ar", arabic] as const,
    [problem, "en", english] as const,
  ]),
)("has words for %s in %s", async (problem, locale, words) => {
  const user = show({}, locale);
  onApply.mockResolvedValue({ problem, remaining: 3 });
  await user.click(screen.getByRole("button"));
  await user.type(screen.getByRole("textbox"), "EID20{Enter}");
  await waitFor(() => expect(said()).toHaveTextContent(words));
});

it.each([
  [1, "أضيفي قطعة واحدة لاستخدام الكود", "Add 1 more piece to use this code"],
  [2, "أضيفي قطعتين لاستخدام الكود", "Add 2 more pieces to use this code"],
  [11, "أضيفي ١١ قطعة لاستخدام الكود", "Add 11 more pieces to use this code"],
])("counts %i missing pieces in words", (remaining, arabic, english) => {
  const coupon = fakeCoupon({ status: "WAITING", problem: "COUPON_MIN_ITEMS", remaining });
  show({ coupon }, "ar");
  expect(screen.getByText(arabic)).toBeVisible();
  show({ coupon }, "en");
  expect(screen.getByText(english)).toBeVisible();
});
