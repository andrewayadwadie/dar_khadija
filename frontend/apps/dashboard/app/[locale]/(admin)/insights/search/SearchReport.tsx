"use client";

import { type components, useApi } from "@dar-khadija/api-client";
import { cairoDay } from "@dar-khadija/i18n";
import { Button, Skeleton, TextField, useLocale } from "@dar-khadija/ui";
import { keepPreviousData } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { type ReactNode, type SubmitEvent, useState } from "react";
import { type Column, DataTable } from "@/components/DataTable";
import { useReadOnly } from "@/lib/write-access";
import { filtersPath, readFilters } from "../../settings/audit-log/filters";

type Searched = components["schemas"]["SearchedText"];
type WithoutResults = components["schemas"]["TextWithoutResults"];

const ONE_DAY = 24 * 60 * 60 * 1000;
const DAYS = 30;

/** The last 30 days in Cairo, today included. */
const lastDays = () => {
  const now = Date.now();
  return { from: cairoDay(new Date(now - (DAYS - 1) * ONE_DAY)), to: cairoDay(new Date(now)) };
};

const isBackwards = ({ from, to }: { from?: string; to?: string }) =>
  from !== undefined && to !== undefined && to < from;

export interface SearchReportProps {
  /** Takes a text to the popular searches. */
  onPopular: (text: string) => void;
  /** Takes a text to the synonyms. */
  onSynonym: (text: string) => void;
}

/** What was searched most, and what found nothing, for a range of days that is in the address. */
export function SearchReport({ onPopular, onSynonym }: SearchReportProps) {
  const t = useTranslations("dashboard.insights.report");
  const { num } = useLocale();
  const api = useApi();
  const readOnly = useReadOnly();
  const params = useSearchParams();
  const [usual] = useState(lastDays);
  const { from, to } = readFilters(params);
  const range = (!from && !to) || isBackwards({ from, to }) ? usual : { from, to };

  const report = api.useQuery(
    "get",
    "/api/v1/admin/insights/search",
    { params: { query: range } },
    { placeholderData: keepPreviousData },
  );
  const { data } = report;

  const text = {
    id: "query",
    header: t("columns.query"),
    cell: ({ query }: { query: string }) => (
      <bdi className="font-semibold wrap-anywhere text-ink-heading">{query}</bdi>
    ),
  };
  const count = {
    id: "count",
    header: t("columns.count"),
    cell: (row: { count: number }) => <span className="tabular-nums">{num(row.count)}</span>,
  };
  const action = (label: string, onTake: (text: string) => void) => ({
    id: "action",
    header: <span className="sr-only">{t("columns.action")}</span>,
    cell: ({ query }: { query: string }) => (
      <span className="flex justify-end">
        <Button size="sm" variant="outline" onClick={() => onTake(query)}>
          {label}
          <span className="sr-only">: {query}</span>
        </Button>
      </span>
    ),
  });

  const top: Column<Searched>[] = [
    text,
    count,
    {
      id: "averageResults",
      header: t("columns.average"),
      cell: ({ averageResults }) => <span className="tabular-nums">{num(averageResults)}</span>,
      // On a phone its place goes to the button, which was cut off at the edge.
      className: "max-sm:hidden",
    },
    ...(readOnly ? [] : [action(t("toPopular"), onPopular)]),
  ];
  const zero: Column<WithoutResults>[] = [
    text,
    count,
    ...(readOnly ? [] : [action(t("toSynonym"), onSynonym)]),
  ];
  const state = {
    rowKey: ({ query }: { query: string }) => query,
    loading: !data && !report.isError,
    error: report.isError,
    onRetry: () => void report.refetch(),
  };

  return (
    <>
      {/* The key empties the fields into the new range, also when she goes back. */}
      <Range key={`${range.from}/${range.to}`} range={range} />
      <p className="text-body text-ink" aria-live="polite">
        {data ? (
          t("total", { count: data.total, shown: num(data.total) })
        ) : (
          <Skeleton className="inline-block h-5 w-48 align-middle" />
        )}
      </p>
      <Section id="top" title={t("top")} lead={t("topLead")}>
        <DataTable<Searched>
          {...state}
          caption={t("top")}
          columns={top}
          rows={data?.top ?? []}
          empty={t("topEmpty")}
        />
      </Section>
      {/* After the first table, whose height is not known before: it would be pushed down. */}
      {!report.isPending && (
        <Section id="zero" title={t("zero")} lead={t("zeroLead")}>
          <DataTable<WithoutResults>
            {...state}
            caption={t("zero")}
            columns={zero}
            rows={data?.zeroResults ?? []}
            empty={t("zeroEmpty")}
          />
        </Section>
      )}
    </>
  );
}

function Section({
  id,
  title,
  lead,
  children,
}: {
  id: string;
  title: string;
  lead: string;
  children: ReactNode;
}) {
  return (
    <section aria-labelledby={id} className="grid grid-cols-1 gap-3">
      <div className="grid gap-0.5">
        <h2 id={id} className="font-display text-heading-3 text-ink-heading">
          {title}
        </h2>
        <p className="text-body-sm text-ink-muted">{lead}</p>
      </div>
      {children}
    </section>
  );
}

function Range({ range }: { range: { from?: string; to?: string } }) {
  const t = useTranslations("dashboard.insights.report");
  const router = useRouter();
  const path = usePathname();
  const [backwards, setBackwards] = useState(false);

  function apply(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const { from, to } = readFilters({ get: (name) => fields.get(name) as string | null });
    setBackwards(isBackwards({ from, to }));
    if (!isBackwards({ from, to })) router.push(filtersPath(path, { from, to, page: 1 }));
  }

  return (
    <form
      aria-label={t("range")}
      onSubmit={apply}
      className="grid items-start gap-4 rounded-lg bg-surface-sunken p-5 sm:grid-cols-[13rem_13rem_auto] sm:justify-start lg:p-6"
    >
      <TextField name="from" type="date" label={t("from")} defaultValue={range.from} />
      <TextField
        name="to"
        type="date"
        label={t("to")}
        defaultValue={range.to}
        error={backwards ? t("backwards") : undefined}
      />
      {/* In line with the fields, below their labels. */}
      <Button type="submit" variant="secondary" className="sm:mt-7">
        {t("apply")}
      </Button>
    </form>
  );
}
