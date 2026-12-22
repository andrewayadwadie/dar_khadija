"use client";

import { type Locale } from "@dar-khadija/i18n";
import { Button, useLocale } from "@dar-khadija/ui";
import { useTranslations } from "next-intl";
import { type ComponentType, useState } from "react";
import type { ListQuery } from "@/lib/listing";
import { countFilters, type Flag } from "@/lib/listing-params";
import { ResultsPending } from "../listing/ResultsPending";
import { FILTER_BUTTON_ID, useFilterState } from "./filter-state";
import type { FilterDrawerProps } from "./FilterDrawer";

export interface FilterButtonProps {
  locale: Locale;
  /** What the page lists before any filter: its category, its collection, a tag or her text. */
  scope: Pick<ListQuery, "category" | "collection" | "tag" | "q">;
  /** Filters the page already fixes, such as best sellers on /best-sellers. */
  hide?: readonly Flag[];
}

/** Opens the filter drawer and says how many filters are on (008 US2). The drawer loads on first use. */
export function FilterButton({ locale, scope, hide }: FilterButtonProps) {
  const t = useTranslations("storefront.filters");
  const { num } = useLocale(locale);
  const { choices, change, pending } = useFilterState();
  const [Drawer, setDrawer] = useState<ComponentType<FilterDrawerProps>>();
  const [open, setOpen] = useState(false);
  const [visit, setVisit] = useState(0);
  const [loading, setLoading] = useState(false);
  const count = countFilters(choices);

  async function show() {
    setLoading(true);
    try {
      const { FilterDrawer } = await import("./FilterDrawer");
      setDrawer(() => FilterDrawer);
      setVisit((times) => times + 1);
      setOpen(true);
    } catch {
      // The connection dropped: the button is ready for another press.
    }
    setLoading(false);
  }

  return (
    <>
      <Button
        id={FILTER_BUTTON_ID}
        variant="outline"
        iconStart="filter"
        aria-haspopup="dialog"
        loading={loading}
        onClick={() => void show()}
      >
        {count > 0 ? (
          <>
            {/* Read out in place of the word and the bare number. */}
            <span className="sr-only">{t("openCount", { count, shown: num(count) })}</span>
            <span aria-hidden>{t("open")}</span>
            <span
              aria-hidden
              className="ms-2 inline-grid h-5 min-w-5 place-items-center rounded-pill bg-selected px-1.5 text-caption text-ink"
            >
              {num(count)}
            </span>
          </>
        ) : (
          t("open")
        )}
      </Button>
      <ResultsPending active={pending} />
      {Drawer && (
        <Drawer
          open={open}
          onClose={() => setOpen(false)}
          visit={visit}
          locale={locale}
          scope={scope}
          hide={hide}
          choices={choices}
          onApply={(next) => {
            setOpen(false);
            change(next);
          }}
        />
      )}
    </>
  );
}
