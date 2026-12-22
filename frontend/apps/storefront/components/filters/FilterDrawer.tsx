"use client";

import type { Locale } from "@dar-khadija/i18n";
import {
  Accordion,
  type AccordionItem,
  Button,
  Checkbox,
  Chip,
  cx,
  Drawer,
  IconButton,
  PriceRange,
  Skeleton,
  useLocale,
} from "@dar-khadija/ui";
import { useTranslations } from "next-intl";
import { type ReactNode, useState } from "react";
import type { ListQuery, ProductFacets, ValueFilter } from "@/lib/listing";
import {
  countFilters,
  type FilterChoices,
  filterChoiceQuery,
  type Flag,
  noFilters,
  STARS,
} from "@/lib/listing-params";
import { useFacets } from "./useFacets";

export interface FilterDrawerProps {
  open: boolean;
  onClose: () => void;
  /** Counts the openings: each starts from the filters in the address. */
  visit: number;
  locale: Locale;
  scope: Pick<ListQuery, "category" | "collection" | "tag" | "q">;
  hide?: readonly Flag[];
  /** The filters in the address. */
  choices: FilterChoices;
  onApply: (choices: FilterChoices) => void;
}

/** The filters of a listing (008 FR-006). What she chooses here changes the page only when she says so. */
export function FilterDrawer({ open, onClose, visit, ...panel }: FilterDrawerProps) {
  const t = useTranslations("storefront.filters");
  return (
    <Drawer open={open} onClose={onClose} label={t("title")}>
      <FilterPanel key={visit} {...panel} open={open} onClose={onClose} />
    </Drawer>
  );
}

function FilterPanel({
  open,
  onClose,
  locale,
  scope,
  hide = [],
  choices,
  onApply,
}: Omit<FilterDrawerProps, "visit">) {
  const t = useTranslations("storefront.filters");
  const { t: ui, num } = useLocale(locale);
  const [draft, setDraft] = useState(choices);
  const { facets, settled, failed, retry } = useFacets(
    locale,
    { ...scope, ...filterChoiceQuery(draft) },
    open,
  );
  const update = (next: Partial<FilterChoices>) => setDraft({ ...draft, ...next });

  const result =
    facets && !failed ? t("show", { count: facets.total, shown: num(facets.total) }) : t("showAny");

  return (
    <div className="flex min-h-full flex-col">
      <header className="sticky top-0 z-2 flex items-center justify-between gap-4 border-b border-line bg-surface-raised px-5 py-3">
        <h2 className="font-display text-heading-3 text-ink-heading">{t("title")}</h2>
        <IconButton icon="close" label={ui("close")} onClick={onClose} />
      </header>
      <div className="flex-1 px-5 py-4">
        {facets ? (
          <Groups
            facets={facets}
            draft={draft}
            opened={choices}
            update={update}
            hide={hide}
            locale={locale}
          />
        ) : failed ? (
          <div role="alert" className="grid justify-items-start gap-3">
            <p>{t("failed")}</p>
            <Button variant="outline" onClick={retry}>
              {t("retry")}
            </Button>
          </div>
        ) : (
          <div className="grid gap-5">
            <p role="status" className="sr-only">
              {t("loading")}
            </p>
            {Array.from({ length: 6 }, (_, index) => (
              <Skeleton key={index} className="h-7 w-full" />
            ))}
          </div>
        )}
      </div>
      <footer className="sticky bottom-0 z-2 flex items-center gap-3 border-t border-line bg-surface-raised px-5 pt-4 pb-[calc(1rem+env(safe-area-inset-bottom))]">
        <Button
          variant="ghost"
          disabled={countFilters(draft) === 0}
          onClick={() => setDraft(noFilters)}
        >
          {t("clear")}
        </Button>
        {/* The number she sees is always of a finished count; while the next one is on its way it dims. */}
        <Button className="flex-1" onClick={() => onApply(draft)}>
          <span className={cx("transition-opacity duration-fast", !settled && "opacity-60")}>
            {result}
          </span>
        </Button>
        {/* Beside the button: inside, it would take the button's name away. */}
        <p role="status" className="sr-only">
          {settled && facets ? result : ""}
        </p>
      </footer>
    </div>
  );
}

/** The groups in the order of FR-006. One with nothing to choose is left out. */
function Groups({
  facets,
  draft,
  opened,
  update,
  hide,
  locale,
}: {
  facets: ProductFacets;
  draft: FilterChoices;
  /** What was on when the drawer opened: those groups start open. */
  opened: FilterChoices;
  update: (next: Partial<FilterChoices>) => void;
  hide: readonly Flag[];
  locale: Locale;
}) {
  const t = useTranslations("storefront.filters");
  const { num } = useLocale(locale);

  /** Muted, but not on a chosen chip: there the contrast would be too low. */
  const count = (value: number, onChosen = false) => (
    <bdi className={cx("tabular-nums", !onChosen && "text-ink-muted")}>({num(value)})</bdi>
  );

  function toggle(name: ValueFilter, value: string) {
    const values = draft[name];
    update({
      [name]: values.includes(value) ? values.filter((each) => each !== value) : [...values, value],
    });
  }

  function group(name: ValueFilter, content: ReactNode[]): AccordionItem[] {
    if (!content.length) return [];
    return [
      {
        id: name,
        label: t(`groups.${name}`),
        note: draft[name].length > 0 && num(draft[name].length),
        defaultOpen: opened[name].length > 0,
        content: (
          <div role="group" aria-label={t(`groups.${name}`)} className="text-ink">
            {name === "sizes" ? (
              <div className="flex flex-wrap gap-2">{content}</div>
            ) : (
              <div className="grid gap-3">{content}</div>
            )}
          </div>
        ),
      },
    ];
  }

  const options = (
    name: Exclude<ValueFilter, "sizes">,
    items: { slug: string; name: string; count: number; hex?: string; parent?: string | null }[],
  ) =>
    group(
      name,
      items.map((item) => (
        <Checkbox
          key={item.slug}
          className={item.parent ? "ms-6" : undefined}
          checked={draft[name].includes(item.slug)}
          onChange={() => toggle(name, item.slug)}
          label={
            <span className="inline-flex flex-wrap items-center gap-2">
              {item.hex && (
                <span
                  aria-hidden
                  style={{ background: item.hex }}
                  className="size-5 rounded-pill border border-line-strong"
                />
              )}
              {item.name} {count(item.count)}
            </span>
          }
        />
      )),
    );

  /** A filter that is on or off. Hidden when nothing has it, unless it is on. */
  const flag = (on: boolean, products: number, label: string, change: () => void) =>
    (on || products > 0) && (
      <Checkbox
        key={label}
        checked={on}
        onChange={change}
        label={
          <>
            {label} {count(products)}
          </>
        }
      />
    );

  const { price } = facets;
  const priceOn = draft.minPrice !== null || draft.maxPrice !== null;
  const first: AccordionItem[] = [
    ...(price && (price.max > price.min || priceOn)
      ? [
          {
            id: "price",
            label: t("groups.price"),
            defaultOpen: true,
            content: (
              // The space keeps the thumbs, which stand out at both ends, inside the drawer.
              <div className="px-1">
                <PriceRange
                  min={price.min}
                  max={price.max}
                  value={[draft.minPrice ?? price.min, draft.maxPrice ?? price.max]}
                  onChange={([low, high]) =>
                    // At its end a thumb limits nothing, so later products there are not left out.
                    update({
                      minPrice: low > price.min ? low : null,
                      maxPrice: high < price.max ? high : null,
                    })
                  }
                  label={t("groups.price")}
                  minLabel={t("from")}
                  maxLabel={t("to")}
                  locale={locale}
                />
              </div>
            ),
          },
        ]
      : []),
    ...options("categories", facets.categories),
    ...options("types", facets.types),
    ...options("ages", facets.ages),
    ...group(
      "sizes",
      facets.sizes.map(({ code, count: products }) => (
        <Chip
          key={code}
          selected={draft.sizes.includes(code)}
          onClick={() => toggle("sizes", code)}
        >
          <bdi dir="ltr">{code}</bdi> {count(products, draft.sizes.includes(code))}
        </Chip>
      )),
    ),
    ...options("colors", facets.colors),
  ];
  const second: AccordionItem[] = [
    ...options("materials", facets.materials),
    ...options("occasions", facets.occasions),
    ...options("seasons", facets.seasons),
    ...options("fits", facets.fits),
  ];
  const flagOf = (name: Flag, products: number) =>
    !hide.includes(name) &&
    flag(draft[name], products, t(`flags.${name}`), () => update({ [name]: !draft[name] }));
  const middle = [
    flagOf("inStock", facets.inStock),
    flagOf("onSale", facets.onSale),
    flag(draft.minRating !== null, facets.rating4plus, t("rating", { stars: num(STARS) }), () =>
      update({ minRating: draft.minRating === null ? STARS : null }),
    ),
  ].filter(Boolean);
  const last = [flagOf("new", facets.isNew), flagOf("bestSeller", facets.bestSeller)].filter(
    Boolean,
  );

  return (
    <div className="grid gap-5">
      {first.length > 0 && <Accordion items={first} />}
      {middle.length > 0 && <div className="grid gap-3">{middle}</div>}
      {second.length > 0 && <Accordion items={second} />}
      {last.length > 0 && <div className="grid gap-3">{last}</div>}
    </div>
  );
}
