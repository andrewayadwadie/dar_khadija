"use client";

import Link from "next/link";
import type { MouseEvent, ReactNode } from "react";
import { cx } from "../cx";
import type { Locale } from "../locale/LocaleProvider";
import { Icon, type IconProps } from "./Icon";
import { Price } from "./Price";
import { Skeleton } from "./Skeleton";

export interface Suggestion {
  /** Unique in the whole list. */
  id: string;
  label: string;
  href: string;
  /** Makes it a product row: a picture (or null for the hanger) beside the name. */
  image?: ReactNode;
  price?: number;
  compareAt?: number;
}

export interface SuggestionGroup {
  id: string;
  label: string;
  items: Suggestion[];
  /** The mark of rows without a picture. */
  icon?: IconProps["name"];
}

export interface SuggestionsListProps {
  /** For the field's `aria-controls`. */
  id: string;
  label: string;
  /** In the order they are shown. A group without items is left out. */
  groups: SuggestionGroup[];
  /** The row the arrow keys are on. */
  activeId?: string | null;
  onSelect?: (suggestion: Suggestion, event: MouseEvent) => void;
  /** Placeholder rows, before there is anything to show. */
  loading?: boolean;
  /** Shown above the groups, for example when nothing was found. */
  empty?: ReactNode;
  /** The rows come in one after the other. Only for the first time the list is shown. */
  entering?: boolean;
  locale?: Locale;
}

/** The element of a row, for the field's `aria-activedescendant`. */
export const suggestionElementId = (listId: string, suggestionId: string) =>
  `${listId}-${suggestionId}`;

const PLACEHOLDERS = 4;

/**
 * What a search field suggests: products, categories and texts in named groups. The field keeps the focus
 * and drives it as an ARIA combobox; the rows are links, so a press or a new tab works as anywhere else.
 */
export function SuggestionsList({
  id,
  label,
  groups,
  activeId,
  onSelect,
  loading = false,
  empty,
  entering = false,
  locale,
}: SuggestionsListProps) {
  if (loading) {
    return (
      <div aria-hidden className="grid gap-3 p-2">
        {Array.from({ length: PLACEHOLDERS }, (_, index) => (
          <div key={index} className="flex items-center gap-3">
            <Skeleton className="h-16 w-12 flex-none" />
            <Skeleton className="h-4 w-2/3" />
          </div>
        ))}
      </div>
    );
  }

  const shown = groups.filter((group) => group.items.length > 0);
  const rows = shown.flatMap((group) => group.items);

  return (
    <div className="grid gap-4">
      {empty}
      {shown.length > 0 && (
        <div id={id} role="listbox" aria-label={label} className="grid gap-4">
          {shown.map((group) => (
            <div key={group.id} role="group" aria-labelledby={`${id}-group-${group.id}`}>
              <p
                id={`${id}-group-${group.id}`}
                role="presentation"
                className="px-2 pb-1 text-caption font-semibold text-ink-muted"
              >
                {group.label}
              </p>
              {group.items.map((item) => {
                const active = item.id === activeId;
                return (
                  <Link
                    key={item.id}
                    id={suggestionElementId(id, item.id)}
                    role="option"
                    aria-selected={active}
                    tabIndex={-1}
                    href={item.href}
                    prefetch={false}
                    onClick={(event) => onSelect?.(item, event)}
                    style={
                      entering ? { transitionDelay: `${rows.indexOf(item) * 40}ms` } : undefined
                    }
                    className={cx(
                      "flex min-h-11 items-center gap-3 rounded-md px-2 py-1.5 text-ink no-underline hover:bg-surface-sunken",
                      active && "bg-selected outline-2 -outline-offset-2 outline-focus",
                      entering &&
                        "transition-[opacity,translate] duration-base ease-out starting:translate-y-2 starting:opacity-0 motion-reduce:starting:translate-y-0",
                    )}
                  >
                    {item.image === undefined ? (
                      <Icon name={group.icon ?? "search"} size={18} className="text-ink-muted" />
                    ) : (
                      <span className="relative grid h-16 w-12 flex-none place-items-center overflow-hidden rounded-sm bg-surface-brand text-ink-muted">
                        {item.image ?? <Icon name="hanger" size={20} />}
                      </span>
                    )}
                    <span className="grid min-w-0 gap-0.5">
                      <span className="line-clamp-2 wrap-anywhere">{item.label}</span>
                      {item.price !== undefined && (
                        <Price
                          amount={item.price}
                          compareAt={item.compareAt}
                          size="sm"
                          showDiscount={false}
                          locale={locale}
                        />
                      )}
                    </span>
                  </Link>
                );
              })}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
