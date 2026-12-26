"use client";

import { useApi } from "@dar-khadija/api-client";
import { TextField } from "@dar-khadija/ui";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { DataTable } from "@/components/DataTable";
import { PageHeader } from "@/components/PageHeader";
import { usePrivateSearch } from "@/lib/use-private-search";
import { useContactColumns } from "./columns";
import { LISTS } from "./customers";

/** The longest name. The API refuses more. */
const MAX_NAME = 100;
/** The API never finds more at once. */
const MAX_ROWS = 10;

/** For order staff: one customer by her name or whole phone, and nothing before that. */
export function CustomerFinder() {
  const t = useTranslations("dashboard");
  const columns = useContactColumns();
  const search = usePrivateSearch();
  const options = useApi().queryOptions("post", "/api/v1/admin/customers/search", {
    body: { q: search.q ?? null },
  });
  const found = useQuery({
    // The generated key includes the body, which is a name or a phone.
    queryKey: [LISTS, "find", search.key],
    queryFn: (context) => options.queryFn({ ...context, queryKey: options.queryKey }),
    enabled: search.q !== undefined,
    placeholderData: keepPreviousData,
    // Names and phones do not stay in memory longer than they are shown.
    gcTime: 0,
  });

  return (
    <>
      <PageHeader title={t("customers.title")} lead={t("customers.find.lead")} />
      {/* The search of the top bar is on this page too. */}
      <div role="search" aria-label={t("customers.title")} className="max-w-130">
        <TextField
          {...search.field}
          aria-label={t("pickers.customer.placeholder")}
          placeholder={t("pickers.customer.placeholder")}
          maxLength={MAX_NAME}
        />
      </div>
      {search.q === undefined ? (
        <p className="text-body text-ink-muted">{t("customers.find.before")}</p>
      ) : (
        <div className="grid gap-3">
          <DataTable
            caption={t("customers.title")}
            columns={columns}
            rows={found.data ?? []}
            rowKey={({ id }) => id}
            empty={t("customers.find.empty")}
            loading={found.isPending}
            error={found.isError}
            onRetry={() => void found.refetch()}
          />
          {found.data?.length === MAX_ROWS && (
            <p role="status" className="text-body-sm text-ink-muted">
              {t("customers.find.more")}
            </p>
          )}
        </div>
      )}
    </>
  );
}
