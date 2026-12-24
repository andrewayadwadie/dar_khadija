"use client";

import { formatShortDate, formatTime } from "@dar-khadija/i18n";
import { useLocale } from "@dar-khadija/ui";
import { useTranslations } from "next-intl";
import { Card } from "@/components/Card";
import { fromCairoInput } from "@/lib/cairo-time";
import {
  canExclude,
  type CouponValues,
  hasMaximum,
  hasValue,
  isBatch,
  MAX,
  wholeNumber,
} from "./coupon-form";

/** What the coupon does, in one sentence, while she fills in the form. */
export function CouponSummary({ values }: { values: CouponValues }) {
  const t = useTranslations("dashboard.coupons.summary");
  const sentence = useCouponSentence()(values);

  return (
    <Card title={t("title")}>
      <p
        data-testid="coupon-summary"
        className={sentence ? "text-body text-ink" : "text-body text-ink-muted"}
      >
        {sentence ?? t("incomplete")}
      </p>
    </Card>
  );
}

/** The rules read back. Null until there is a discount; a field she has not filled in rightly is left out. */
function useCouponSentence() {
  const t = useTranslations("dashboard.coupons.summary");
  const { lang, num, money } = useLocale();
  const counted = (count: number) => ({ count, shown: num(count) });

  function discount(values: CouponValues): string[] | null {
    if (!hasValue(values)) return [t("freeShipping")];
    const value = wholeNumber(values.value, values.type === "Percentage" ? 100 : undefined);
    if (value === null) return null;
    if (values.type === "FixedAmount") return [t("fixedAmount", { amount: money(value) })];
    const most = hasMaximum(values) ? wholeNumber(values.maxDiscount) : null;
    return [
      t("percentage", { value: num(value) }),
      ...(most === null ? [] : [t("upTo", { amount: money(most) })]),
    ];
  }

  function products({ type, scope, categoryIds, products }: CouponValues): string[] {
    const isFree = type === "FreeShipping";
    if (scope === "All") return isFree ? [] : [t("onAll")];
    const count = scope === "Categories" ? categoryIds.length : products.length;
    if (count === 0) return [];
    return [t(`${isFree ? "with" : "on"}${scope}`, counted(count))];
  }

  function dates({ startsAt, endsAt }: CouponValues): string[] {
    const [start, end] = [fromCairoInput(startsAt), fromCairoInput(endsAt)];
    if (!start) return [];
    // A whole day needs no time: from its first minute, or to its last one.
    const when = (moment: string, typed: string, whole: string) =>
      typed.endsWith(whole)
        ? formatShortDate(moment, lang)
        : `${formatShortDate(moment, lang)} ${formatTime(moment, lang)}`;
    const from = when(start, startsAt, "T00:00");
    return [end ? t("between", { from, to: when(end, endsAt, "T23:59") }) : t("since", { from })];
  }

  return (values: CouponValues): string | null => {
    const gives = discount(values);
    if (!gives) return null;
    const minSubtotal = wholeNumber(values.minSubtotal);
    const minItems = wholeNumber(values.minItems);
    const perCustomer = wholeNumber(values.perCustomerLimit);
    const limit = isBatch(values) ? null : wholeNumber(values.usageLimit);
    const codes = isBatch(values) ? wholeNumber(values.codesCount, MAX.codes) : null;
    const customers = values.onlyChosenCustomers ? values.customers.length : 0;
    const except = canExclude(values) ? values.excludedProducts.length : 0;

    const separator = lang === "ar" ? "، " : ", ";
    const parts = [
      // Arabic reads the discount and what it is on as one phrase.
      [...gives, ...products(values)].join(lang === "ar" ? " " : separator),
      except > 0 && t("except", counted(except)),
      values.excludeSaleItems && t("notOnSale"),
      minSubtotal !== null && t("minSubtotal", { amount: money(minSubtotal) }),
      minItems !== null && t("minItems", counted(minItems)),
      values.firstOrderOnly && t("firstOrder"),
      customers > 0 && t("chosenCustomers", counted(customers)),
      ...dates(values),
      perCustomer !== null
        ? t("perCustomer", counted(perCustomer))
        : values.perCustomerLimit.trim() === "" && t("perCustomerAny"),
      limit !== null && t("limit", counted(limit)),
      codes !== null && t("batch", counted(codes)),
    ].filter((part) => part !== false);
    return `${parts.join(separator)}.${values.isActive ? "" : ` ${t("off")}`}`;
  };
}
