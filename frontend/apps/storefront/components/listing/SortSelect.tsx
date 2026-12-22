"use client";

import { Select } from "@dar-khadija/ui";
import { useTranslations } from "next-intl";
import { parseAsInteger, useQueryStates } from "nuqs";
import { useTransition } from "react";
import { listingParsers, SORTS } from "@/lib/listing-params";
import { useKeepFocus } from "./keep-focus";
import { ResultsPending } from "./ResultsPending";

const isSort = (value: string): value is (typeof SORTS)[number] =>
  (SORTS as readonly string[]).includes(value);

const SORT_ID = "listing-sort";

/**
 * The listing's order (006 US5). A change is a new entry in the history, so back brings the earlier order,
 * and the list starts again from page 1. The server draws the new list; the chips stay as they are.
 */
export function SortSelect() {
  const t = useTranslations("storefront.listing");
  const [pending, startTransition] = useTransition();
  const keepFocus = useKeepFocus();
  const [{ sort }, setChoices] = useQueryStates(
    { sort: listingParsers.sort, page: parseAsInteger },
    { history: "push", shallow: false, scroll: false, startTransition },
  );

  return (
    <div className="w-full sm:ms-auto sm:w-64">
      <Select
        id={SORT_ID}
        label={t("sort")}
        value={sort}
        options={SORTS.map((value) => ({ value, label: t(`sorts.${value}`) }))}
        onChange={(event) => {
          const value = event.target.value;
          if (!isSort(value)) return;
          keepFocus(SORT_ID);
          void setChoices({ sort: value, page: null });
        }}
      />
      <ResultsPending active={pending} />
    </div>
  );
}
