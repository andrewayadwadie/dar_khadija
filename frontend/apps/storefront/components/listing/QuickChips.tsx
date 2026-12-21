"use client";

import { Chip } from "@dar-khadija/ui";
import { useTranslations } from "next-intl";
import { parseAsInteger, useQueryStates } from "nuqs";
import { useTransition } from "react";
import { CHIPS, listingParsers } from "@/lib/listing-params";
import { useKeepFocus } from "./keep-focus";
import { ResultsPending } from "./ResultsPending";

/**
 * In stock, On sale and New (006 US5): toggles that all must hold. Each press is a new entry in the history
 * and starts the list again from page 1; the sort stays as it is.
 */
export function QuickChips() {
  const t = useTranslations("storefront.listing");
  const [pending, startTransition] = useTransition();
  const keepFocus = useKeepFocus();
  const [choices, setChoices] = useQueryStates(
    {
      inStock: listingParsers.inStock,
      onSale: listingParsers.onSale,
      new: listingParsers.new,
      page: parseAsInteger,
    },
    { history: "push", shallow: false, scroll: false, startTransition },
  );

  return (
    <div role="group" aria-label={t("quick")} className="flex flex-wrap gap-2">
      {CHIPS.map((chip) => (
        <Chip
          key={chip}
          id={`listing-chip-${chip}`}
          selected={choices[chip]}
          onClick={() => {
            keepFocus(`listing-chip-${chip}`);
            void setChoices({ [chip]: !choices[chip], page: null });
          }}
        >
          {t(`chips.${chip}`)}
        </Chip>
      ))}
      <ResultsPending active={pending} />
    </div>
  );
}
