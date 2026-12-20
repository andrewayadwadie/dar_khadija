import { formatNumber, type Locale } from "@dar-khadija/i18n";
import { Icon } from "@dar-khadija/ui";
import { getTranslations } from "next-intl/server";
import Link from "next/link";

type PageLink = number | "gap";

/** The first and last pages, the current one with its neighbours, and a gap for each run left out. */
export function pageLinks(current: number, last: number): PageLink[] {
  const shown = new Set([1, last, current - 1, current, current + 1]);
  const links: PageLink[] = [];
  for (let page = 1; page <= last; page++) {
    // A gap would hide a single page, so that page is shown instead.
    const lone = page - 1 > 0 && shown.has(page - 1) && shown.has(page + 1);
    if (shown.has(page) || lone) links.push(page);
    else if (links.at(-1) !== "gap") links.push("gap");
  }
  return links;
}

const box =
  "inline-flex min-h-11 min-w-11 items-center justify-center rounded-md px-3 text-label tabular-nums";

export async function PageLinks({
  locale,
  page,
  last,
  path,
}: {
  locale: Locale;
  page: number;
  last: number;
  /** The list's address without a query; page 1 is this address itself. */
  path: string;
}) {
  if (last <= 1) return null;
  const t = await getTranslations({ locale, namespace: "storefront.bestSellers" });
  const href = (to: number) => (to === 1 ? path : `${path}?page=${to}`);
  const number = (value: number) => formatNumber(value, locale, { useGrouping: false });

  return (
    <nav aria-label={t("pages")} className="flex justify-center">
      <ul className="flex flex-wrap items-center justify-center gap-1">
        {page > 1 && (
          <li>
            <Link
              href={href(page - 1)}
              prefetch={false}
              aria-label={t("previous")}
              className={`${box} hover:bg-surface-sunken`}
            >
              <Icon name="chevron-start" />
            </Link>
          </li>
        )}
        {pageLinks(page, last).map((link, index) =>
          link === "gap" ? (
            <li key={`gap-${index}`} aria-hidden="true" className={`${box} text-ink-muted`}>
              …
            </li>
          ) : (
            <li key={link}>
              <Link
                href={href(link)}
                prefetch={false}
                aria-label={t("page", { page: number(link) })}
                aria-current={link === page ? "page" : undefined}
                className={`${box} ${
                  link === page
                    ? "bg-accent-soft font-semibold text-accent-text"
                    : "hover:bg-surface-sunken"
                }`}
              >
                {number(link)}
              </Link>
            </li>
          ),
        )}
        {page < last && (
          <li>
            <Link
              href={href(page + 1)}
              prefetch={false}
              aria-label={t("next")}
              className={`${box} hover:bg-surface-sunken`}
            >
              <Icon name="chevron-end" />
            </Link>
          </li>
        )}
      </ul>
    </nav>
  );
}
