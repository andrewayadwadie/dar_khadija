"use client";

import { useApi } from "@dar-khadija/api-client";
import { cx, useLocale } from "@dar-khadija/ui";
import { useQueries } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { KINDS, type Kind } from "./lookup-form";

export const LIST = "/api/v1/admin/lookups/{kind}";
export const GUIDES = "/api/v1/admin/size-guides";

/** One link per list, with how many items it has; the open one is marked as the current page. */
export function KindTabs({ current }: { current: Kind | "size-guides" }) {
  const t = useTranslations("dashboard.catalog.lookups");
  const { lang, num } = useLocale();
  const api = useApi();
  // The same queries as each tab's own list, so opening one shows it at once.
  const lists = useQueries({
    queries: KINDS.map((kind) => api.queryOptions("get", LIST, { params: { path: { kind } } })),
  });
  const guides = api.useQuery("get", GUIDES);
  const tabs = [
    ...KINDS.map((kind, at) => ({ id: kind, count: lists[at]?.data?.length })),
    { id: "size-guides" as const, count: guides.data?.length },
  ];

  return (
    <nav aria-label={t("tabsLabel")}>
      <ul className="flex flex-wrap gap-2">
        {tabs.map(({ id, count }) => {
          const open = id === current;
          return (
            <li key={id}>
              <Link
                href={`/${lang}/catalog/lookups/${id}`}
                aria-current={open ? "page" : undefined}
                className={cx(
                  "inline-flex h-11 items-center gap-1.5 rounded-pill border-[1.5px] px-5 text-label whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus",
                  open
                    ? "border-secondary bg-secondary text-on-secondary"
                    : "border-line-strong text-ink hover:bg-surface-sunken",
                )}
              >
                {t(`kinds.${id}.tab`)}
                {/* Room for the count before it comes, so the tabs do not wrap anew. */}
                <span className="inline-block min-w-[3ch] text-start tabular-nums">
                  {count !== undefined && num(count)}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
