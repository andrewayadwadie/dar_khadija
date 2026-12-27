"use client";

import { useApi } from "@dar-khadija/api-client";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { startTransition, useOptimistic } from "react";
import { DataTable } from "@/components/DataTable";
import { PageHeader } from "@/components/PageHeader";
import { usePermissions } from "@/lib/auth/use-permissions";
import { usePrivateSearch } from "@/lib/use-private-search";
import { CustomerFilters } from "./CustomerFilters";
import { useColumns } from "./columns";
import { LISTS } from "./customers";
import { ExportButton } from "./ExportButton";
import { type Filters, filtersPath, hasFilters, readFilters } from "./filters";

const PAGE_SIZE = 24;

/** Everyone with an account, for the Owner and Managers. */
export function CustomerList() {
  const t = useTranslations("dashboard.customers");
  const { can } = usePermissions();
  const path = usePathname();
  const router = useRouter();
  const filters = readFilters(useSearchParams());
  // What she chose shows at once, while the address is on its way.
  const [chosen, choose] = useOptimistic(filters);
  const columns = useColumns();
  const search = usePrivateSearch(() => {
    if (filters.page > 1)
      router.replace(filtersPath(path, { ...filters, page: 1 }), { scroll: false });
  });

  const go = (next: Partial<Filters>) =>
    startTransition(() => {
      const wanted = { ...chosen, ...next, page: 1 };
      choose(wanted);
      router.push(filtersPath(path, wanted), { scroll: false });
    });

  const options = useApi().queryOptions("post", "/api/v1/admin/customers/list", {
    body: { ...filters, q: search.q, pageSize: PAGE_SIZE },
  });
  const list = useQuery({
    // The generated key holds the body, and with it a name, a phone or an email.
    queryKey: [LISTS, "list", search.key, filters],
    queryFn: (context) => options.queryFn({ ...context, queryKey: options.queryKey }),
    // Customers register and order while she looks at other pages.
    staleTime: 0,
    placeholderData: keepPreviousData,
  });

  return (
    <>
      <PageHeader
        title={t("title")}
        lead={t("lead")}
        action={
          can("customers.export") && (
            <ExportButton
              filters={filters}
              q={search.q}
              total={list.isPlaceholderData ? undefined : list.data?.total}
            />
          )
        }
      />
      <CustomerFilters filters={chosen} search={search.field} onChange={go} />
      <div className="grid gap-3">
        <DataTable
          caption={t("title")}
          columns={columns}
          rows={list.data?.items ?? []}
          rowKey={({ id }) => id}
          empty={t(search.q || hasFilters(filters) ? "empty" : "emptyAll")}
          loading={list.isPending}
          error={list.isError && !list.data}
          onRetry={() => void list.refetch()}
          paging={
            list.data && {
              page: list.data.page,
              pageSize: list.data.pageSize,
              total: list.data.total,
              href: (page) => filtersPath(path, { ...filters, page }),
            }
          }
        />
        {/* The rows would push it down. */}
        {!list.isPending && <p className="text-body-sm text-ink-muted">{t("note")}</p>}
      </div>
    </>
  );
}
