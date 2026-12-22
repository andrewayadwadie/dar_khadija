"use client";

import { Button, Chip, Skeleton } from "@dar-khadija/ui";
import { useTranslations } from "next-intl";
import type { ValueFilter } from "@/lib/listing";
import { countFilters, type FilterChoices } from "@/lib/listing-params";
import { ResultsPending } from "../listing/ResultsPending";
import { useFilterState } from "./filter-state";

/** One filter that is on, named by the server. */
export type AppliedFilter =
  | { filter: ValueFilter; value: string; label: string }
  | { filter: "price" | "minRating" | "bestSeller"; label: string };

/**
 * The drawer's filters that are on, each with a button that takes it off at once, and one for all
 * (008 US2). The quick chips above already show whether they are on, so they are not repeated.
 *
 * The row follows what she chose, not the answer: a chip she takes off leaves and a new one has its place
 * at the press, so the results never move by themselves when they arrive.
 */
export function AppliedChips({ items }: { items: AppliedFilter[] }) {
  const t = useTranslations("storefront.filters");
  const { choices, change, clear, pending } = useFilterState();
  const shown = items.filter((item) => isOn(item, choices));
  const coming = Math.max(0, countFilters(choices, "drawer") - shown.length);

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

  if (shown.length + coming === 0) return <ResultsPending active={pending} />;
  return (
    <div className="flex flex-wrap items-center gap-2">
      {shown.length > 0 && (
        <ul aria-label={t("applied")} className="contents">
          {shown.map((item) => (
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
      )}
      {Array.from({ length: coming }, (_, index) => (
        <Skeleton key={index} className="h-9 w-24 rounded-pill!" />
      ))}
      <Button variant="link" onClick={clear}>
        {t("clear")}
      </Button>
      <ResultsPending active={pending} />
    </div>
  );
}

function isOn(item: AppliedFilter, choices: FilterChoices) {
  switch (item.filter) {
    case "price":
      return choices.minPrice !== null || choices.maxPrice !== null;
    case "minRating":
      return choices.minRating !== null;
    case "bestSeller":
      return choices.bestSeller;
    default:
      return choices[item.filter].includes(item.value);
  }
}
