"use client";

import { useTranslations } from "next-intl";

/**
 * While a new sort or chip is being drawn, marks the page so the grid dims (`data-results-pending`, read by
 * CSS in ListingPage) and tells screen readers. The control keeps its focus and place.
 */
export function ResultsPending({ active }: { active: boolean }) {
  const t = useTranslations("storefront.listing");
  return (
    <>
      {active && <span data-results-pending hidden />}
      <span role="status" className="sr-only">
        {active ? t("updating") : ""}
      </span>
    </>
  );
}
