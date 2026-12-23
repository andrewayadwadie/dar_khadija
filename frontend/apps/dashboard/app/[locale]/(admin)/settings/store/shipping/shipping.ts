import type { components } from "@dar-khadija/api-client";
import type { useTranslations } from "next-intl";
import { z } from "zod";
import { mergeFields, mergeRows } from "@/lib/use-settings-form";

type Schemas = components["schemas"];
export type AdminSettings = Schemas["AdminSettings"];
type T = ReturnType<typeof useTranslations<"dashboard.store">>;

/** As in the API (Governorate, SiteSettings). */
export const LIMITS = {
  lowStock: { min: 1, max: 50 },
  openOrders: { min: 1, max: 20 },
  days: { min: 1, max: 30 },
  returnSummary: 300,
} as const;

/** Shown at first; the rest open with one click. */
export const FIRST_ROWS = 10;

/** Numbers are kept as she typed them, in Arabic or Latin digits. */
export interface GovernorateRow {
  id: number;
  nameAr: string;
  nameEn: string;
  shippingFee: string;
  deliveryDaysMin: string;
  deliveryDaysMax: string;
  isActive: boolean;
}

export interface ShippingValues {
  freeShippingThreshold: string;
  lowStockThreshold: string;
  /** Empty is no maximum. */
  maxOrderTotal: string;
  maxOpenOrders: string;
  returnSummaryAr: string;
  returnSummaryEn: string;
  governorates: GovernorateRow[];
}

/** Latin digits and a dot, without spaces or thousands separators. */
export const latin = (typed: string) =>
  typed
    .trim()
    .replace(/[٠-٩]/g, (digit) => String(digit.charCodeAt(0) - 0x660))
    .replace(/[٫,]/g, (mark) => (mark === "٫" ? "." : ""))
    .replace(/[\s٬]/g, "");

/** The other way: how a saved number is shown in Arabic. */
export const shown = (value: number | null | undefined, lang: string) => {
  if (value === null || value === undefined) return "";
  const text = String(value);
  return lang === "ar"
    ? text.replace(/\d/g, (digit) => String.fromCharCode(0x660 + Number(digit)))
    : text;
};

const isAmount = (typed: string) => /^\d{1,13}(\.\d{1,2})?$/.test(latin(typed));
const isWhole = (typed: string) => /^\d{1,3}$/.test(latin(typed));
const amount = (typed: string) => (latin(typed) === "" ? null : Number(latin(typed)));

/** What can be active: a fee, and both delivery days. */
export const missingForActive = (row: GovernorateRow) =>
  [
    !latin(row.shippingFee) && "shippingFee",
    !latin(row.deliveryDaysMin) && "deliveryDaysMin",
    !latin(row.deliveryDaysMax) && "deliveryDaysMax",
  ].filter((field): field is "shippingFee" | "deliveryDaysMin" | "deliveryDaysMax" => !!field);

export function shippingSchema(t: T, num: (value: number) => string) {
  const days = t("shipping.daysRange", { min: num(LIMITS.days.min), max: num(LIMITS.days.max) });
  const row = z
    .object({
      id: z.number(),
      nameAr: z.string(),
      nameEn: z.string(),
      shippingFee: z.string(),
      deliveryDaysMin: z.string(),
      deliveryDaysMax: z.string(),
      isActive: z.boolean(),
    })
    .superRefine((governorate, context) => {
      const issue = (path: keyof GovernorateRow, message: string) =>
        context.addIssue({ code: "custom", path: [path], message });

      if (latin(governorate.shippingFee) && !isAmount(governorate.shippingFee)) {
        issue("shippingFee", t("shipping.feeInvalid"));
      }
      const [min, max] = [amount(governorate.deliveryDaysMin), amount(governorate.deliveryDaysMax)];
      const outside = (typed: string, value: number | null) =>
        value !== null && (!isWhole(typed) || value < LIMITS.days.min || value > LIMITS.days.max);
      if (outside(governorate.deliveryDaysMin, min)) issue("deliveryDaysMin", days);
      else if (outside(governorate.deliveryDaysMax, max)) issue("deliveryDaysMax", days);
      else if (min !== null && max !== null && min > max)
        issue("deliveryDaysMax", t("shipping.daysOrder"));
      else if ((min === null) !== (max === null)) {
        issue(min === null ? "deliveryDaysMin" : "deliveryDaysMax", t("shipping.daysBoth"));
      }

      if (governorate.isActive) {
        for (const field of missingForActive(governorate))
          issue(field, t("shipping.neededToActivate"));
      }
    });

  const summary = z
    .string()
    .trim()
    .max(
      LIMITS.returnSummary,
      t("shipping.returnSummaryLength", { max: num(LIMITS.returnSummary) }),
    )
    .refine((text) => !text.includes("<"), t("shipping.returnSummaryPlainText"));

  const optionalAmount = z
    .string()
    .refine(
      (typed) => !latin(typed) || (isAmount(typed) && Number(latin(typed)) > 0),
      t("shipping.thresholdInvalid"),
    );

  const wholeWithin = ({ min, max }: { min: number; max: number }) =>
    z.string().refine(
      (typed) => {
        const value = amount(typed);
        return isWhole(typed) && value !== null && value >= min && value <= max;
      },
      t("shipping.wholeRange", { min: num(min), max: num(max) }),
    );

  return z.object({
    returnSummaryAr: summary,
    returnSummaryEn: summary,
    freeShippingThreshold: optionalAmount,
    lowStockThreshold: wholeWithin(LIMITS.lowStock),
    maxOrderTotal: optionalAmount,
    maxOpenOrders: wholeWithin(LIMITS.openOrders),
    governorates: z.array(row),
  });
}

export const toValues = ({ shipping }: AdminSettings, lang: string): ShippingValues => ({
  freeShippingThreshold: shown(shipping.freeShippingThreshold, lang),
  lowStockThreshold: shown(shipping.lowStockThreshold, lang),
  maxOrderTotal: shown(shipping.maxOrderTotal, lang),
  maxOpenOrders: shown(shipping.maxOpenOrders, lang),
  returnSummaryAr: shipping.returnSummaryAr ?? "",
  returnSummaryEn: shipping.returnSummaryEn ?? "",
  governorates: shipping.governorates.map((governorate) => ({
    id: governorate.id,
    nameAr: governorate.nameAr,
    nameEn: governorate.nameEn,
    shippingFee: shown(governorate.shippingFee, lang),
    deliveryDaysMin: shown(governorate.deliveryDaysMin, lang),
    deliveryDaysMax: shown(governorate.deliveryDaysMax, lang),
    isActive: governorate.isActive,
  })),
});

/** Every governorate, in the order of the form. The API names a refused one by its place here. */
export const toRequest = (values: ShippingValues, version: number): Schemas["UpdateShipping"] => ({
  freeShippingThreshold: amount(values.freeShippingThreshold),
  lowStockThreshold: Number(latin(values.lowStockThreshold)),
  maxOrderTotal: amount(values.maxOrderTotal),
  maxOpenOrders: Number(latin(values.maxOpenOrders)),
  returnSummaryAr: values.returnSummaryAr.trim() || null,
  returnSummaryEn: values.returnSummaryEn.trim() || null,
  governorates: values.governorates.map((governorate) => ({
    id: governorate.id,
    shippingFee: amount(governorate.shippingFee),
    deliveryDaysMin: amount(governorate.deliveryDaysMin),
    deliveryDaysMax: amount(governorate.deliveryDaysMax),
    isActive: governorate.isActive,
  })),
  version,
});

/** Her changes on top of the newest copy: field by field, governorate by governorate, her order if she moved one. */
export function merge(
  base: ShippingValues,
  mine: ShippingValues,
  latest: ShippingValues,
): ShippingValues {
  const { governorates: baseRows, ...baseRest } = base;
  const { governorates: mineRows, ...mineRest } = mine;
  const { governorates: latestRows, ...latestRest } = latest;
  return {
    ...mergeFields(baseRest, mineRest, latestRest),
    // Governorates are never added or removed, so no new ids are needed.
    governorates: mergeRows(baseRows, mineRows, latestRows, () => 0),
  };
}

/** Puts the moved rows back into the places of the whole list that they held before. */
export function reorderWithin(all: GovernorateRow[], moved: GovernorateRow[]): GovernorateRow[] {
  const ids = new Set(moved.map(({ id }) => id));
  const queue = [...moved];
  return all.map((row) => (ids.has(row.id) ? (queue.shift() ?? row) : row));
}
