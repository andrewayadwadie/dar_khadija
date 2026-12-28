"use client";

import { ApiError, type components, useApi } from "@dar-khadija/api-client";
import { Alert, Button, IconButton, Skeleton, TextField, useLocale } from "@dar-khadija/ui";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { useFieldArray, useForm, useWatch } from "react-hook-form";
import { contentLanguages, directionOf } from "@/components/BilingualFields";
import { FormError } from "@/components/FormError";
import { LoadError } from "@/components/PageGuard";
import { SortableList } from "@/components/SortableList";
import { useToast } from "@/components/ToastProvider";
import { useUnsavedWarning } from "@/lib/use-settings-form";
import { useReadOnly } from "@/lib/write-access";
import { z } from "@/lib/zod";
import { newId } from "../../settings/store/contact/contact";
import { StickyBar } from "../../settings/store/SaveBar";

type Text = components["schemas"]["PopularSearchText"];
type Row = Text & { id: number };
interface Values {
  items: Row[];
}

const LIST = "/api/v1/admin/popular-searches";
const MAX = 5;
const MAX_LENGTH = 60;
const fields = { ar: "textAr", en: "textEn" } as const;

const toRows = (texts: Text[]): Row[] => texts.map((text) => ({ ...text, id: newId() }));
const sameText = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
const textsOf = (rows: Row[]) =>
  rows.map(({ textAr, textEn }) => ({ textAr: textAr.trim(), textEn: textEn.trim() }));

function schemaOf(
  t: ReturnType<typeof useTranslations<"dashboard.insights.popular">>,
  max: string,
) {
  const text = z.string().trim().min(2, t("needed")).max(MAX_LENGTH, t("tooLong", { max }));
  return z.object({
    items: z
      .array(z.object({ id: z.number(), textAr: text, textEn: text }))
      .superRefine((rows, context) => {
        for (const field of Object.values(fields)) {
          rows.forEach((row, at) => {
            const first = rows.findIndex((other) => sameText(other[field], row[field]));
            if (row[field].trim() && first < at) {
              context.addIssue({ code: "custom", path: [at, field], message: t("twice") });
            }
          });
        }
      }),
  });
}

export interface PopularSearchesProps {
  /** A text from the report, for a new row. */
  taken?: string;
  /** It was saved or dropped. */
  onDone: () => void;
}

/** The searches that the shop offers before she types: at most five, in order, in both languages (FR-012). */
export function PopularSearches(props: PopularSearchesProps) {
  const t = useTranslations("dashboard.insights.popular");
  const list = useApi().useQuery("get", LIST);

  if (list.isError) return <LoadError onRetry={() => void list.refetch()} />;
  if (!list.data) {
    return (
      <div role="status" className="grid gap-2" aria-busy aria-label={t("loading")}>
        {[1, 2, 3].map((key) => (
          <Skeleton key={key} className="h-25 rounded-md" />
        ))}
      </div>
    );
  }
  return <PopularForm {...props} texts={list.data} />;
}

function PopularForm({ taken, onDone, texts }: PopularSearchesProps & { texts: Text[] }) {
  const t = useTranslations("dashboard.insights.popular");
  const { num } = useLocale();
  const readOnly = useReadOnly();
  const api = useApi();
  const queryClient = useQueryClient();
  const toast = useToast();
  const save = api.useMutation("put", LIST);
  const [saved, setSaved] = useState(() => toRows(texts));
  // The text from the report waits in a row of its own: only its other language is missing.
  const [arrival] = useState(() => {
    if (!taken || readOnly) return undefined;
    if (saved.some((row) => sameText(row.textAr, taken) || sameText(row.textEn, taken))) {
      return { kind: "known" as const };
    }
    if (saved.length >= MAX) return { kind: "full" as const };
    const text = taken.slice(0, MAX_LENGTH);
    const isArabic = /[\u0600-\u06ff]/.test(text);
    const row = { id: newId(), textAr: isArabic ? text : "", textEn: isArabic ? "" : text };
    return { kind: "added" as const, row };
  });
  const form = useForm<Values>({
    resolver: zodResolver(schemaOf(t, num(MAX_LENGTH))),
    defaultValues: { items: arrival?.kind === "added" ? [...saved, arrival.row] : saved },
  });
  const { errors, isSubmitted } = form.formState;
  const { replace } = useFieldArray({ control: form.control, name: "items", keyName: "key" });
  const items = useWatch({ control: form.control, name: "items" });
  const unsaved = JSON.stringify(items) !== JSON.stringify(saved);
  useUnsavedWarning(unsaved, t("leave"));

  const setItems = (next: Row[]) => {
    // Mistakes are kept by place in the list, so they would stay behind when rows move.
    form.clearErrors();
    replace(next);
    if (isSubmitted) void form.trigger();
  };
  const nameOf = (row: Row) =>
    row.textAr.trim() || row.textEn.trim() || t("row", { n: num(items.indexOf(row) + 1) });

  async function store(values: Values) {
    try {
      const next = await save.mutateAsync({ body: { items: textsOf(values.items) } });
      queryClient.setQueryData(api.queryOptions("get", LIST).queryKey, next);
      const rows = toRows(next);
      setSaved(rows);
      form.reset({ items: rows });
      toast("success", t("saved"));
      onDone();
    } catch {
      // Shown above the list.
    }
  }

  function discard() {
    form.reset({ items: saved });
    save.reset();
    onDone();
  }

  const refused = save.error instanceof ApiError && save.error.code === "VALIDATION_FAILED";

  return (
    <form noValidate onSubmit={form.handleSubmit(store)} className="grid grid-cols-1 gap-5">
      <p className="max-w-narrow text-body-sm text-ink-muted">{t("lead", { max: num(MAX) })}</p>
      {refused ? <Alert tone="danger">{t("refused")}</Alert> : <FormError error={save.error} />}
      {arrival && arrival.kind !== "added" && taken && (
        <Alert tone="info">{t(arrival.kind, { text: taken, max: num(MAX) })}</Alert>
      )}
      {items.length === 0 ? (
        <p className="rounded-md border border-dashed border-line-strong p-8 text-center text-body text-ink-muted">
          {t("empty")}
        </p>
      ) : (
        <SortableList
          items={items}
          label={t("title")}
          nameOf={nameOf}
          disabled={readOnly}
          onReorder={setItems}
        >
          {(row) => {
            const at = items.findIndex(({ id }) => id === row.id);
            const name = nameOf(row);
            return (
              <div
                role="group"
                aria-label={name}
                className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-3 gap-y-3 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]"
              >
                {contentLanguages.map((language) => (
                  <div
                    key={language}
                    className={language === "en" ? "max-md:order-last max-md:col-span-full" : ""}
                  >
                    <TextField
                      {...form.register(`items.${at}.${fields[language]}`)}
                      lang={language}
                      dir={directionOf(language)}
                      label={t(fields[language])}
                      maxLength={MAX_LENGTH}
                      readOnly={readOnly}
                      error={errors.items?.[at]?.[fields[language]]?.message}
                    />
                  </div>
                ))}
                {!readOnly && (
                  <IconButton
                    icon="trash"
                    variant="quiet"
                    label={t("remove", { name })}
                    className="mt-7 text-danger!"
                    onClick={() => setItems(items.filter(({ id }) => id !== row.id))}
                  />
                )}
              </div>
            );
          }}
        </SortableList>
      )}
      {!readOnly &&
        (items.length >= MAX ? (
          <p className="text-body-sm text-ink-muted">{t("limit", { max: num(MAX) })}</p>
        ) : (
          <Button
            variant="outline"
            iconStart="plus"
            className="justify-self-start"
            onClick={() => setItems([...items, { id: newId(), textAr: "", textEn: "" }])}
          >
            {t("add")}
          </Button>
        ))}
      {unsaved && !readOnly && (
        <StickyBar dot={Object.keys(errors).length ? "errors" : "unsaved"} text={t("changed")}>
          <Button variant="ghost" onClick={discard} disabled={save.isPending}>
            {t("discard")}
          </Button>
          <Button type="submit" loading={save.isPending}>
            {t("save")}
          </Button>
        </StickyBar>
      )}
    </form>
  );
}
