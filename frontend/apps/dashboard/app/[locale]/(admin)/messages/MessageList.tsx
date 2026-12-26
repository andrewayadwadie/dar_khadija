"use client";

import { useApi } from "@dar-khadija/api-client";
import { Alert, Chip, Select, TextField, useLocale } from "@dar-khadija/ui";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { startTransition, useEffect, useId, useOptimistic, useState } from "react";
import { DataTable } from "@/components/DataTable";
import { PageHeader } from "@/components/PageHeader";
import { useColumns } from "./columns";
import {
  type Filters,
  filtersPath,
  MAX_SEARCH,
  readFilters,
  statuses,
  type Topic,
  topics,
} from "./filters";
import { LISTS, useMessageCounts } from "./messages";

const PAGE_SIZE = 24;
const SEARCH_DELAY = 400;

/** What shoppers wrote on the contact page, newest first. */
export function MessageList() {
  const t = useTranslations("dashboard.messages");
  const api = useApi();
  const path = usePathname();
  const router = useRouter();
  const filters = readFilters(useSearchParams());
  // What she chose shows at once, while the address is on its way.
  const [chosen, choose] = useOptimistic(filters);
  const instance = useId();
  const [text, setText] = useState("");
  const [search, setSearch] = useState({ text: "", revision: 0 });
  const columns = useColumns();
  const counts = useMessageCounts().data;

  const go = (next: Partial<Filters>) =>
    startTransition(() => {
      const wanted = { ...chosen, ...next, page: 1 };
      choose(wanted);
      router.push(filtersPath(path, wanted), { scroll: false });
    });

  function updateSearch() {
    const trimmed = text.trim();
    if (trimmed === search.text) return;
    setSearch({ text: trimmed, revision: search.revision + 1 });
    if (filters.page > 1)
      router.replace(filtersPath(path, { ...filters, page: 1 }), { scroll: false });
  }

  useEffect(() => {
    if (text.trim() === search.text) return;
    const timer = setTimeout(updateSearch, SEARCH_DELAY);
    return () => clearTimeout(timer);
  });

  const options = api.queryOptions("post", "/api/v1/admin/messages/search", {
    body: { ...filters, q: search.text || undefined, pageSize: PAGE_SIZE },
  });
  const list = useQuery({
    // The generated hook's own key holds the body, and with it a name or a phone.
    queryKey: [LISTS, instance, filters, search.revision],
    queryFn: (context) => options.queryFn({ ...context, queryKey: options.queryKey }),
    // Colleagues work on the same messages: she sees who has one whenever she comes back.
    staleTime: 0,
    placeholderData: keepPreviousData,
  });

  // Messages leave a status when they are answered, and the last page can become empty.
  const total = list.data?.total ?? 0;
  const last = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const isPastTheEnd = list.data !== undefined && !list.isPlaceholderData && filters.page > last;
  useEffect(() => {
    if (isPastTheEnd)
      router.replace(filtersPath(path, { ...filters, page: last }), { scroll: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once for each time it happens
  }, [isPastTheEnd]);

  const empty = search.text || filters.type ? "empty" : emptyTexts[filters.status ?? "All"];

  return (
    <>
      <PageHeader title={t("title")} lead={t("lead")} />
      {counts?.emailsFail && (
        <Alert tone="warning" title={t("emailsFail")}>
          {t("emailsFailLead")}
        </Alert>
      )}
      <div className="grid gap-3">
        <StatusChips status={chosen.status} onChoose={(status) => go({ status })} />
        {chosen.status === "Spam" && <p className="text-body-sm text-ink-muted">{t("spamLead")}</p>}
      </div>
      <div
        role="search"
        aria-label={t("filters")}
        className="grid items-end gap-3 sm:grid-cols-2 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)]"
      >
        <TextField
          type="search"
          aria-label={t("search")}
          placeholder={t("search")}
          iconStart="search"
          maxLength={MAX_SEARCH}
          value={text}
          onChange={(event) => setText(event.currentTarget.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") updateSearch();
          }}
        />
        <Select
          label={t("topic")}
          value={chosen.type ?? ""}
          onChange={({ currentTarget: { value } }) =>
            go({ type: (value || undefined) as Topic | undefined })
          }
          options={[
            { value: "", label: t("allTopics") },
            ...topics.map((topic) => ({ value: topic, label: t(`topics.${topic}`) })),
          ]}
        />
      </div>
      <DataTable
        caption={t("title")}
        columns={columns}
        rows={list.data?.items ?? []}
        rowKey={({ id }) => id}
        empty={t(empty)}
        loading={list.isPending || isPastTheEnd}
        error={list.isError && !list.data}
        onRetry={() => void list.refetch()}
        paging={
          list.data && {
            page: list.data.page,
            pageSize: list.data.pageSize,
            total,
            href: (page) => filtersPath(path, { ...filters, page }),
          }
        }
      />
    </>
  );
}

/** Why a list without a search or a topic is empty. */
const emptyTexts = {
  All: "emptyAll",
  New: "emptyNew",
  InProgress: "empty",
  Replied: "empty",
  Closed: "empty",
  Spam: "empty",
} as const;

function StatusChips({
  status: chosen,
  onChoose,
}: {
  status: Filters["status"];
  onChoose: (status: Filters["status"]) => void;
}) {
  const t = useTranslations("dashboard.messages");
  const { num } = useLocale();
  const counts = useMessageCounts().data;
  const numbers = counts && {
    New: counts.new,
    InProgress: counts.inProgress,
    Replied: counts.replied,
    Closed: counts.closed,
    Spam: counts.spam,
    // As its list: without spam.
    All: counts.new + counts.inProgress + counts.replied + counts.closed,
  };

  return (
    <div role="group" aria-label={t("statusFilter")} className="flex flex-wrap gap-2">
      {([undefined, ...statuses] as const).map((status) => (
        <Chip
          key={status ?? "All"}
          selected={status === chosen}
          onClick={() => onChoose(status)}
          className="px-4"
        >
          {t(`statuses.${status ?? "All"}`)}{" "}
          {/* Room for the number from the start, so the chips do not move when it comes. */}
          <span className="inline-block min-w-[4ch] text-start tabular-nums">
            {numbers && num(numbers[status ?? "All"])}
          </span>
        </Chip>
      ))}
    </div>
  );
}
