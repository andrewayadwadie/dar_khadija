"use client";

import { type components, useApi } from "@dar-khadija/api-client";
import { Badge, cx, Icon, Skeleton, useLocale } from "@dar-khadija/ui";
import { FileText } from "lucide-react";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Card } from "@/components/Card";
import { LoadError } from "@/components/PageGuard";
import { isPageKey } from "./pages";

/** The store's fixed pages, and which of them shoppers cannot see or see in an older version. */
export function PagesList() {
  const t = useTranslations("dashboard");
  const { lang } = useLocale();
  const pathname = usePathname();
  const { data: pages, isError, refetch } = useApi().useQuery("get", "/api/v1/admin/pages");
  const root = `/${lang}/settings/store/pages`;

  return (
    // On a phone there is room for the list or for a page, not for both.
    <Card title={t("store.pages.list")} className={cx(pathname !== root && "max-lg:hidden")}>
      {pages ? (
        <nav aria-label={t("store.pages.list")}>
          <ul className="grid gap-1">
            {pages.map((page) => {
              if (!isPageKey(page.key)) return null;
              const href = `${root}/${page.key}`;
              const isOpen = pathname === href;
              return (
                <li key={page.key}>
                  <Link
                    href={href}
                    prefetch={false}
                    aria-current={isOpen ? "page" : undefined}
                    className={cx(
                      "flex min-h-12 items-center gap-2.5 rounded-sm px-3 py-2 text-label transition-colors",
                      isOpen
                        ? "bg-accent-soft font-semibold text-accent-text"
                        : "text-ink hover:bg-surface-sunken",
                    )}
                  >
                    <Icon name={FileText} size={18} />
                    <span className="min-w-0 flex-1">{t(`store.pages.names.${page.key}`)}</span>
                    <PageBadges page={page} />
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
      ) : isError ? (
        <LoadError onRetry={() => void refetch()} />
      ) : (
        <div role="status" aria-label={t("common.loading")} className="grid gap-1">
          {Array.from({ length: 5 }, (_, index) => (
            <Skeleton key={index} className="h-12" />
          ))}
        </div>
      )}
    </Card>
  );
}

function PageBadges({ page }: { page: components["schemas"]["PageSummary"] }) {
  const t = useTranslations("dashboard.store.pages");

  return (
    <span className="flex flex-wrap justify-end gap-1">
      {page.publishedAt && <Badge tone="success">{t("published")}</Badge>}
      {page.hasUnpublishedChanges && <Badge tone="warning">{t("draft")}</Badge>}
      {!page.publishedAt && !page.hasUnpublishedChanges && <Badge>{t("unpublished")}</Badge>}
    </span>
  );
}
