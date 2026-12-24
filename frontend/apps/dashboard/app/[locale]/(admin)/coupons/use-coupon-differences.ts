import { useLocale } from "@dar-khadija/ui";
import { useCategoryChoices, useProductName } from "../catalog/products/products";
import { useEntryTexts } from "../settings/audit-log/use-entry-texts";
import type { Difference } from "../settings/store/Conflict";
import { type CouponValues, toTerms } from "./coupon-form";

type Term = keyof ReturnType<typeof toTerms>;

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** What a colleague saved meanwhile beside what she typed, in the words of the audit log. */
export function useCouponDifferences() {
  const { lang } = useLocale();
  const texts = useEntryTexts();
  const productName = useProductName();
  const categories = useCategoryChoices();

  function shown(term: Term, values: CouponValues): string {
    const names = (chosen: string[]) => chosen.join(lang === "ar" ? "، " : ", ");
    if (term === "categoryIds")
      return names(
        values.categoryIds.map(
          (id) => categories?.find((category) => category.id === id)?.label ?? `#${id}`,
        ),
      );
    if (term === "productIds") return names(values.products.map(productName));
    if (term === "excludedProductIds") return names(values.excludedProducts.map(productName));
    if (term === "customerIds") return names(values.customers.map(({ name }) => name));
    const value = toTerms(values)[term];
    return value === null || value === "" ? "" : texts.value(term, value, "Coupon");
  }

  return (mine: CouponValues, latest: CouponValues): Difference[] => {
    const [hers, saved] = [toTerms(mine), toTerms(latest)];
    return (Object.keys(hers) as Term[])
      .filter((term) => !same(hers[term], saved[term]))
      .map((term) => ({
        field: texts.field(term === "customerIds" ? "customersChangedAt" : term, "Coupon"),
        mine: shown(term, mine),
        latest: shown(term, latest),
        ltr: texts.isLatin(term),
      }));
  };
}
