import type { components } from "@dar-khadija/api-client";
import type { useTranslations } from "next-intl";
import { fromCairoInput, toCairoInput } from "@/lib/cairo-time";
import { latin } from "@/lib/latin";
import { z } from "@/lib/zod";

type Schemas = components["schemas"];
export type CouponView = Schemas["CouponView"];
export type CouponType = Schemas["CouponType"];
export type CouponScope = Schemas["CouponScope"];
export type ChosenProduct = Schemas["ChosenProduct"];
export type ChosenCustomer = Schemas["ChosenCustomer"];
type T = ReturnType<typeof useTranslations<"dashboard.coupons.errors">>;

export const couponTypes = ["Percentage", "FixedAmount", "FreeShipping"] as const;
export const couponScopes = ["All", "Categories", "Products"] as const;
/** One code that many can use, or a batch of codes that work once each. */
export const codesKinds = ["One", "Many"] as const;

/** The limits of the API (Coupon). */
export const MAX = {
  name: 100,
  title: 100,
  description: 300,
  number: 1_000_000,
  categories: 100,
  products: 200,
  codes: 1000,
  customers: 200,
};

/** The form's fields in the order she reads them. Numbers and dates are kept as she typed them. */
export interface CouponValues {
  /** Only a new coupon has the choice. */
  codes: (typeof codesKinds)[number];
  code: string;
  codePrefix: string;
  codesCount: string;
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
  onlyChosenCustomers: boolean;
  customers: ChosenCustomer[];
  /** Cairo's wall clock, as a datetime-local field holds it. */
  startsAt: string;
  endsAt: string;
  usageLimit: string;
  perCustomerLimit: string;
  isActive: boolean;
}

export const emptyCoupon = (now: Date): CouponValues => ({
  codes: "One",
  code: "",
  codePrefix: "",
  codesCount: "",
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
  onlyChosenCustomers: false,
  customers: [],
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

/** What the form shows and sends depends on the codes, the type and the scope; the rest waits, in case she goes back. */
export const isBatch = ({ codes }: Pick<CouponValues, "codes">) => codes === "Many";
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

    if (isBatch(values)) {
      if (!/^[A-Z0-9-]{2,15}$/.test(cleanCode(values.codePrefix)))
        say("codePrefix", t("prefixFormat"));
      if (wholeNumber(values.codesCount, MAX.codes) === null)
        say("codesCount", t("count", { max: num(MAX.codes) }));
    } else {
      const code = cleanCode(values.code);
      if (!code) say("code", t("codeNeeded"));
      else if (!/^[A-Z0-9-]{3,30}$/.test(code)) say("code", t("codeFormat"));
    }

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
    if (values.onlyChosenCustomers && values.customers.length === 0)
      say("customers", t("customerNeeded"));

    if (!values.startsAt) say("startsAt", t("startNeeded"));
    // The same format on both sides, so the text compares as the time does.
    else if (values.endsAt && values.endsAt <= values.startsAt) say("endsAt", t("endBeforeStart"));

    // A batch is used up when its codes are.
    if (!isBatch(values)) optional("usageLimit", count);
    optional("perCustomerLimit", count);
  });
}

const text = (typed: string) => typed.trim() || null;
const typedNumber = (value: number | null) => (value === null ? "" : String(value));

export function toValues(saved: CouponView | null, now: Date): CouponValues {
  if (!saved) return emptyCoupon(now);
  return {
    codes: saved.codePrefix === null ? "One" : "Many",
    code: saved.code ?? "",
    codePrefix: saved.codePrefix ?? "",
    codesCount: saved.codePrefix === null ? "" : String(saved.codesCount),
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
    onlyChosenCustomers: saved.onlyChosenCustomers,
    customers: saved.customers,
    startsAt: toCairoInput(saved.startsAt),
    endsAt: toCairoInput(saved.endsAt),
    usageLimit: typedNumber(saved.usageLimit),
    perCustomerLimit: typedNumber(saved.perCustomerLimit),
    isActive: saved.isActive,
  };
}

/**
 * A new coupon with the rules of another one (US4). It needs its own code and waits until she switches it on;
 * a batch gets new codes from the same prefix. What was deleted meanwhile cannot be chosen again.
 */
export function toCopy(original: CouponView, now: Date): CouponValues {
  const exists = ({ isDeleted }: { isDeleted: boolean }) => !isDeleted;
  return {
    ...toValues(original, now),
    code: "",
    isActive: false,
    categoryIds: original.categories.filter(exists).map(({ id }) => id),
    products: original.products.filter(exists),
    excludedProducts: original.excludedProducts.filter(exists),
  };
}

const idsOf = (chosen: { id: number }[]) => chosen.map(({ id }) => id);

/** Only what the form shows: a maximum she typed before she chose a fixed amount is not sent. */
export const toTerms = (values: CouponValues) => ({
  code: isBatch(values) ? null : cleanCode(values.code),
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
  onlyChosenCustomers: values.onlyChosenCustomers,
  customerIds: values.onlyChosenCustomers ? idsOf(values.customers) : [],
  // The rules have checked it; an unreadable date is refused by the API.
  startsAt: fromCairoInput(values.startsAt) ?? "",
  endsAt: fromCairoInput(values.endsAt),
  usageLimit: isBatch(values) ? null : wholeNumber(values.usageLimit),
  perCustomerLimit: wholeNumber(values.perCustomerLimit),
  isActive: values.isActive,
});

export const toBody = (values: CouponValues): Schemas["CreateCoupon"] => ({
  ...toTerms(values),
  ...(isBatch(values) && {
    codePrefix: cleanCode(values.codePrefix),
    codesCount: wholeNumber(values.codesCount, MAX.codes),
  }),
});

/** The API names what was chosen by its ids. */
export const fieldOf = (field: string) =>
  field.replace(/\[\d+\]$/, "").replace(/^(excludedProduct|product|customer)Ids$/, "$1s");
