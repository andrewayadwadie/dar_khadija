"use client";

import { cx, useLocale } from "@dar-khadija/ui";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { tabs } from "./tabs";

/** Links and not a tab list: each tab has its own address and its own form. */
export function StoreTabs() {
  const t = useTranslations("dashboard.store");
  const { lang } = useLocale();
  const pathname = usePathname();

  return (
    <nav aria-label={t("title")}>
      <ul className="flex flex-wrap gap-2">
        {tabs.map(({ key, path }) => {
          const href = `/${lang}/settings/store${path}`;
          const isOpen = pathname === href || pathname.startsWith(`${href}/`);
          return (
            <li key={key}>
              <Link
                href={href}
                prefetch={false}
                aria-current={isOpen ? "page" : undefined}
                className={cx(
                  "inline-flex h-11 items-center rounded-pill border px-4.5 text-label whitespace-nowrap transition-colors",
                  isOpen
                    ? "border-transparent bg-secondary font-semibold text-on-secondary"
                    : "border-line bg-surface-raised text-ink hover:bg-surface-sunken",
                )}
              >
                {t(`tabs.${key}`)}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
