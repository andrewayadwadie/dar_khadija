import type { components } from "@dar-khadija/api-client";
import type { useTranslations } from "next-intl";
import { z } from "zod";
import { fromCairoInput, toCairoInput } from "@/lib/cairo-time";
import { latin } from "@/lib/latin";

type Schemas = components["schemas"];
export type CouponView = Schemas["CouponView"];
export type CouponType = Schemas["CouponType"];
export type CouponScope = Schemas["CouponScope"];
export type ChosenProduct = Schemas["ChosenProduct"];
type T = ReturnType<typeof useTranslations<"dashboard.coupons.errors">>;

export const couponTypes = ["Percentage", "FixedAmount", "FreeShipping"] as const;
export const couponScopes = ["All", "Categories", "Products"] as const;

/** The limits of the API (Coupon). */
export const MAX = {
  name: 100,
  title: 100,
  description: 300,
  number: 1_000_000,
  categories: 100,
  products: 200,
};

/** The form's fields in the order she reads them. Numbers and dates are kept as she typed them. */
export interface CouponValues {
  code: string;
  name: string;
  titleAr: string;
  titleEn: string;
  descriptionAr: string;
  descriptionEn: string;
  type: CouponType;
  /** A percentage or pounds; not shown for free shipping. */
  value: string;
  maxDiscount: string;
  minSubtotal: string;
  minItems: string;
  firstOrderOnly: boolean;
  excludeSaleItems: boolean;
  scope: CouponScope;
  categoryIds: number[];
  products: ChosenProduct[];
  excludedProducts: ChosenProduct[];
  /** Cairo's wall clock, as a datetime-local field holds it. */
  startsAt: string;
  endsAt: string;
  usageLimit: string;
  perCustomerLimit: string;
  isActive: boolean;
}

export const emptyCoupon = (now: Date): CouponValues => ({
  code: "",
  name: "",
  titleAr: "",
  titleEn: "",
  descriptionAr: "",
  descriptionEn: "",
  type: "Percentage",
  value: "",
  maxDiscount: "",
  minSubtotal: "",
  minItems: "",
  firstOrderOnly: false,
  excludeSaleItems: false,
  scope: "All",
  categoryIds: [],
  products: [],
  excludedProducts: [],
  startsAt: toCairoInput(now),
  endsAt: "",
  usageLimit: "",
  perCustomerLimit: "1",
  isActive: true,
});

/** The code as the server keeps it: capitals, Latin digits, plain hyphens, and nothing that cannot be seen. */
export const cleanCode = (typed: string) =>
  typed
    .replace(/[\s\p{Cc}\p{Cf}]/gu, "")
    .replace(/[\p{Pd}\u2212]/gu, "-")
    .replace(/[٠-٩]/g, (digit) => String(digit.charCodeAt(0) - 0x660))
    .toUpperCase();

/** A whole number from 1 to `most`, or null: nothing typed, or something else. */
export function wholeNumber(typed: string, most = MAX.number) {
  const text = latin(typed);
  const number = /^\d{1,9}$/.test(text) ? Number(text) : 0;
  return number >= 1 && number <= most ? number : null;
}

/** What the form shows and sends depends on the type and the scope; the rest waits, in case she goes back. */
export const hasMaximum = ({ type }: Pick<CouponValues, "type">) => type === "Percentage";
export const hasValue = ({ type }: Pick<CouponValues, "type">) => type !== "FreeShipping";
export const canExclude = ({ scope }: Pick<CouponValues, "scope">) => scope !== "Products";

/** The rules of the API, which checks them again. */
export function couponSchema(t: T, num: (value: number) => string) {
  return z.custom<CouponValues>().superRefine((values, context) => {
    const say = (path: keyof CouponValues, message: string) =>
      context.addIssue({ code: "custom", path: [path], message });
    const optional = (field: keyof CouponValues & string, message: string) => {
      const typed = String(values[field]).trim();
      if (typed && wholeNumber(typed) === null) say(field, message);
    };
    const pounds = t("pounds", { max: num(MAX.number) });
    const count = t("count", { max: num(MAX.number) });

    const code = cleanCode(values.code);
    if (!code) say("code", t("codeNeeded"));
    else if (!/^[A-Z0-9-]{3,30}$/.test(code)) say("code", t("codeFormat"));

    if (!values.name.trim()) say("name", t("nameNeeded"));
    else if (values.name.trim().length > MAX.name)
      say("name", t("tooLong", { max: num(MAX.name) }));

    for (const stem of ["title", "description"] as const) {
      const [ar, en] = [values[`${stem}Ar`].trim(), values[`${stem}En`].trim()];
      for (const [language, text] of [
        ["Ar", ar],
        ["En", en],
      ] as const) {
        if (!text && (ar || en)) say(`${stem}${language}`, t("bothLanguages"));
        if (text.length > MAX[stem])
          say(`${stem}${language}`, t("tooLong", { max: num(MAX[stem]) }));
      }
    }

    if (values.type === "Percentage" && wholeNumber(values.value, 100) === null)
      say("value", t("percentage"));
    if (values.type === "FixedAmount" && wholeNumber(values.value) === null) say("value", pounds);
    if (hasMaximum(values)) optional("maxDiscount", pounds);

    optional("minSubtotal", pounds);
    optional("minItems", count);

    if (values.scope === "Categories") {
      if (values.categoryIds.length === 0) say("categoryIds", t("categoryNeeded"));
      if (values.categoryIds.length > MAX.categories)
        say("categoryIds", t("tooMany", { max: num(MAX.categories) }));
    }
    if (values.scope === "Products" && values.products.length === 0)
      say("products", t("productNeeded"));

    if (!values.startsAt) say("startsAt", t("startNeeded"));
    // The same format on both sides, so the text compares as the time does.
    else if (values.endsAt && values.endsAt <= values.startsAt) say("endsAt", t("endBeforeStart"));

    optional("usageLimit", count);
    optional("perCustomerLimit", count);
  });
}

const text = (typed: string) => typed.trim() || null;
const typedNumber = (value: number | null) => (value === null ? "" : String(value));

export function toValues(saved: CouponView | null, now: Date): CouponValues {
  if (!saved) return emptyCoupon(now);
  return {
    code: saved.code ?? "",
    name: saved.name,
    titleAr: saved.titleAr ?? "",
    titleEn: saved.titleEn ?? "",
    descriptionAr: saved.descriptionAr ?? "",
    descriptionEn: saved.descriptionEn ?? "",
    type: saved.type,
    value: typedNumber(saved.value),
    maxDiscount: typedNumber(saved.maxDiscount),
    minSubtotal: typedNumber(saved.minSubtotal),
    minItems: typedNumber(saved.minItems),
    firstOrderOnly: saved.firstOrderOnly,
    excludeSaleItems: saved.excludeSaleItems,
    scope: saved.scope,
    categoryIds: saved.categories.map(({ id }) => id),
    products: saved.products,
    excludedProducts: saved.excludedProducts,
    startsAt: toCairoInput(saved.startsAt),
    endsAt: toCairoInput(saved.endsAt),
    usageLimit: typedNumber(saved.usageLimit),
    perCustomerLimit: typedNumber(saved.perCustomerLimit),
    isActive: saved.isActive,
  };
}

const idsOf = (products: ChosenProduct[]) => products.map(({ id }) => id);

/** Only what the form shows: a maximum she typed before she chose a fixed amount is not sent. */
export const toBody = (values: CouponValues): Schemas["CreateCoupon"] => ({
  code: cleanCode(values.code),
  name: values.name.trim(),
  titleAr: text(values.titleAr),
  titleEn: text(values.titleEn),
  descriptionAr: text(values.descriptionAr),
  descriptionEn: text(values.descriptionEn),
  type: values.type,
  value: hasValue(values) ? wholeNumber(values.value) : null,
  maxDiscount: hasMaximum(values) ? wholeNumber(values.maxDiscount) : null,
  minSubtotal: wholeNumber(values.minSubtotal),
  minItems: wholeNumber(values.minItems),
  firstOrderOnly: values.firstOrderOnly,
  excludeSaleItems: values.excludeSaleItems,
  scope: values.scope,
  categoryIds: values.scope === "Categories" ? values.categoryIds : [],
  productIds: values.scope === "Products" ? idsOf(values.products) : [],
  excludedProductIds: canExclude(values) ? idsOf(values.excludedProducts) : [],
  // The rules have checked it; an unreadable date is refused by the API.
  startsAt: fromCairoInput(values.startsAt) ?? "",
  endsAt: fromCairoInput(values.endsAt),
  usageLimit: wholeNumber(values.usageLimit),
  perCustomerLimit: wholeNumber(values.perCustomerLimit),
  isActive: values.isActive,
});

/** The API names what was chosen by its ids. */
export const fieldOf = (field: string) =>
  field.replace(/\[\d+\]$/, "").replace(/^(excludedProduct|product)Ids$/, "$1s");
