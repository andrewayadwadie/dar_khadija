"use client";

import { useApi } from "@dar-khadija/api-client";
import { Badge, Button, useLocale } from "@dar-khadija/ui";
import { keepPreviousData } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { usePathname, useSearchParams } from "next/navigation";
import { LoadError } from "@/components/PageGuard";
import { PageHeader } from "@/components/PageHeader";
import { AuditFilters } from "./AuditFilters";
import { AuditTable } from "./AuditTable";
import { filtersPath, readFilters } from "./filters";

const PAGE_SIZE = 24;
/** The most that the API gives at once; see Admins.tsx. */
const ALL_ADMINS = 100;

export function AuditLog() {
  const t = useTranslations("dashboard.audit");
  const path = usePathname();
  const filters = readFilters(useSearchParams());
  const api = useApi();
  const log = api.useQuery(
    "get",
    "/api/v1/admin/audit-log",
    { params: { query: { ...filters, pageSize: PAGE_SIZE } } },
    // Entries arrive with every change anywhere in the dashboard, so it is always read again.
    { staleTime: 0, placeholderData: keepPreviousData },
  );
  const admins = api.useQuery("get", "/api/v1/admin/users", {
    params: { query: { page: 1, pageSize: ALL_ADMINS } },
  }).data?.items;

  return (
    <>
      <PageHeader title={t("title")} lead={t("lead")} action={<Badge>{t("readOnly")}</Badge>} />
      <AuditFilters
        // A new address fills the form anew, also after "back". The list of names may come later.
        key={`${filtersPath("", { ...filters, page: 1 })} ${admins ? "ready" : ""}`}
        filters={filters}
        admins={admins}
      />
      {log.isError ? (
        <LoadError onRetry={() => void log.refetch()} />
      ) : (
        <>
          <AuditTable entries={log.data?.items} admins={admins} />
          {log.data && (
            <Pages
              page={filters.page}
              shown={log.data.items.length}
              total={log.data.total}
              pathOf={(page) => filtersPath(path, { ...filters, page })}
            />
          )}
        </>
      )}
    </>
  );
}

function Pages({
  page,
  shown,
  total,
  pathOf,
}: {
  page: number;
  shown: number;
  total: number;
  pathOf: (page: number) => string;
}) {
  const t = useTranslations("dashboard.audit");
  const { num } = useLocale();
  const before = (page - 1) * PAGE_SIZE;

  return (
    <nav aria-label={t("pages")} className="flex flex-wrap items-center justify-between gap-4">
      <p role="status" className="text-body-sm text-ink-muted">
        {shown > 0 &&
          t("range", {
            from: num(before + 1),
            to: num(before + shown),
            count: total,
            total: num(total),
          })}
      </p>
      <div className="flex gap-2">
        <PageLink path={page > 1 ? pathOf(page - 1) : undefined}>{t("previous")}</PageLink>
        <PageLink path={before + shown < total && shown > 0 ? pathOf(page + 1) : undefined} next>
          {t("next")}
        </PageLink>
      </div>
    </nav>
  );
}

/** Without a path there is no such page. */
function PageLink({
  path,
  next,
  children,
}: {
  path: string | undefined;
  next?: boolean;
  children: string;
}) {
  return (
    <Button
      variant="outline"
      size="sm"
      href={path}
      disabled={!path}
      iconEnd={next ? "arrow-end" : undefined}
    >
      {children}
    </Button>
  );
}
