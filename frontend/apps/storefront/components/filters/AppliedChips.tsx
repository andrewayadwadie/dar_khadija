"use client";

import { Button, Chip } from "@dar-khadija/ui";
import { useTranslations } from "next-intl";
import type { ValueFilter } from "@/lib/listing";
import type { FilterChoices } from "@/lib/listing-params";
import { ResultsPending } from "../listing/ResultsPending";
import { useFilterState } from "./filter-state";

/** One filter that is on. */
export type AppliedFilter =
  | { filter: ValueFilter; value: string; label: string }
  | { filter: "price" | "minRating" | "bestSeller"; label: string };

/**
 * The drawer's filters that are on, each with a button that takes it off at once, and one for all
 * (008 US2). The quick chips above already show whether they are on, so they are not repeated.
 */
export function AppliedChips({ items }: { items: AppliedFilter[] }) {
  const t = useTranslations("storefront.filters");
  const { choices, change, clear, pending } = useFilterState();

  function without(item: AppliedFilter): Partial<FilterChoices> {
    switch (item.filter) {
      case "price":
        return { minPrice: null, maxPrice: null };
      case "minRating":
        return { minRating: null };
      case "bestSeller":
        return { bestSeller: false };
      default:
        return { [item.filter]: choices[item.filter].filter((value) => value !== item.value) };
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <ul aria-label={t("applied")} className="contents">
        {items.map((item) => (
          <li key={"value" in item ? `${item.filter}-${item.value}` : item.filter}>
            <Chip
              removeLabel={t("remove", { name: item.label })}
              onRemove={() => change(without(item))}
            >
              <bdi>{item.label}</bdi>
            </Chip>
          </li>
        ))}
      </ul>
      <Button variant="link" onClick={clear}>
        {t("clear")}
      </Button>
      <ResultsPending active={pending} />
    </div>
  );
}
