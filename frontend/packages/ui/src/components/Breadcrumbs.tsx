"use client";

import Link from "next/link";
import { type Locale, useLocale } from "../locale/LocaleProvider";
import { Icon } from "./Icon";

export interface BreadcrumbsProps {
  /** The last one is the current page. */
  items: { label: string; href?: string }[];
  label?: string;
  locale?: Locale;
}

export function Breadcrumbs({ items, label, locale }: BreadcrumbsProps) {
  const { t } = useLocale(locale);

  return (
    <nav aria-label={label ?? t("breadcrumb")}>
      <ol className="flex flex-wrap items-center gap-1.5 text-body-sm">
        {items.map(({ label: text, href }, index) => {
          const current = index === items.length - 1;
          return (
            <li key={index} className="inline-flex items-center gap-1.5 text-ink-subtle">
              {href && !current ? (
                <Link
                  href={href}
                  className="inline-flex min-h-6 items-center text-ink-muted hover:text-accent-text hover:underline"
                >
                  {text}
                </Link>
              ) : (
                <span
                  aria-current={current ? "page" : undefined}
                  className={current ? "font-medium text-ink" : undefined}
                >
                  {text}
                </span>
              )}
              {!current && <Icon name="chevron-end" size={14} />}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
