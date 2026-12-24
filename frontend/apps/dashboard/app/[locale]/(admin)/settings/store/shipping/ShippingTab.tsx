"use client";

import { useApi } from "@dar-khadija/api-client";
import { Alert, Skeleton, TextArea, TextField, useLocale } from "@dar-khadija/ui";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { FormProvider, type Path, useFormContext, useWatch } from "react-hook-form";
import { Card } from "@/components/Card";
import { FormError } from "@/components/FormError";
import { LoadError } from "@/components/PageGuard";
import { useToast } from "@/components/ToastProvider";
import { latin } from "@/lib/latin";
import { useSettingsForm } from "@/lib/use-settings-form";
import { Conflict, type Difference } from "../Conflict";
import { useReadOnly } from "../read-only";
import { SaveBar } from "../SaveBar";
import { GovernoratesCard } from "./GovernoratesCard";
import { OrderLimitsCard } from "./OrderLimitsCard";
import {
  type AdminSettings,
  LIMITS,
  merge,
  shippingSchema,
  type ShippingValues,
  toRequest,
  toValues,
} from "./shipping";

const SETTINGS = "/api/v1/admin/settings";

export function ShippingTab() {
  const t = useTranslations("dashboard.common");
  const { data: settings, isError, refetch } = useApi().useQuery("get", SETTINGS);

  if (settings) return <ShippingForm settings={settings} />;
  if (isError) return <LoadError onRetry={() => void refetch()} />;
  return (
    <div role="status" aria-label={t("loading")} className="grid gap-6">
      <Skeleton className="h-60 rounded-lg!" />
      <Skeleton className="h-60 rounded-lg!" />
      <Skeleton className="h-200 rounded-lg!" />
    </div>
  );
}

function ShippingForm({ settings }: { settings: AdminSettings }) {
  const t = useTranslations("dashboard.store.shipping");
  const tStore = useTranslations("dashboard.store");
  const { num, lang } = useLocale();
  const readOnly = useReadOnly();
  const toast = useToast();
  const api = useApi();
  const queryClient = useQueryClient();
  const query = api.queryOptions("get", SETTINGS);
  const { mutateAsync } = api.useMutation("put", "/api/v1/admin/settings/shipping");
  /** Bumped to show every governorate, so that a mistake is never hidden by the filter. */
  const [reveal, setReveal] = useState(0);

  const {
    form,
    submit,
    isDirty,
    isSaving,
    error,
    errorCount,
    conflict,
    base,
    discard,
    takeLatest,
    applyMine,
  } = useSettingsForm<ShippingValues, AdminSettings>({
    saved: settings,
    versionOf: ({ shipping }) => shipping.version,
    toValues: (saved) => toValues(saved, lang),
    resolver: zodResolver(shippingSchema(tStore, num)),
    save: (values, version) => mutateAsync({ body: toRequest(values, version) }),
    loadLatest: () => queryClient.fetchQuery({ ...query, staleTime: 0 }),
    merge,
    onSaved(saved) {
      queryClient.setQueryData(query.queryKey, saved);
      toast("success", tStore("saved"));
    },
    onMistakes(fields) {
      setReveal((count) => count + 1);
      // After the hidden rows are drawn.
      requestAnimationFrame(() => {
        const first = fields.find((field) => field !== "governorates");
        if (first) form.setFocus(first as Path<ShippingValues>);
      });
    },
  });

  const { errors } = form.formState;

  return (
    <FormProvider {...form}>
      <form noValidate onSubmit={submit} className="grid grid-cols-1 gap-6">
        {conflict && (
          <Conflict
            savedAt={conflict.shipping.savedAt}
            savedBy={conflict.shipping.savedBy}
            differences={differences(form.getValues(), toValues(conflict, lang), t, lang)}
            onTakeLatest={takeLatest}
            onApplyMine={applyMine}
          />
        )}
        {errorCount > 0 && (
          <Alert tone="danger" title={tStore("errors.title")}>
            {tStore("errors.lead", { count: errorCount })}
          </Alert>
        )}
        <FormError error={error} />

        <Card title={t("limits")}>
          <div className="grid items-start gap-x-6 gap-y-5 md:grid-cols-2">
            <TextField
              {...form.register("lowStockThreshold")}
              readOnly={readOnly}
              inputMode="numeric"
              label={t("lowStock")}
              hint={t("lowStockHint", {
                min: num(LIMITS.lowStock.min),
                max: num(LIMITS.lowStock.max),
              })}
              error={errors.lowStockThreshold?.message}
            />
            <TextField
              {...form.register("freeShippingThreshold")}
              readOnly={readOnly}
              inputMode="decimal"
              label={t("freeShipping")}
              hint={t("freeShippingHint")}
              error={errors.freeShippingThreshold?.message}
            />
          </div>
        </Card>

        <OrderLimitsCard />

        <Card title={t("returns")}>
          <div className="grid items-start gap-x-6 gap-y-5 md:grid-cols-2">
            <ReturnSummary field="returnSummaryAr" dir="rtl" readOnly={readOnly} />
            <ReturnSummary field="returnSummaryEn" dir="ltr" readOnly={readOnly} />
          </div>
        </Card>

        <GovernoratesCard reveal={reveal} />

        {!readOnly && (
          <SaveBar
            state={
              conflict ? "conflict" : errorCount > 0 ? "errors" : isDirty ? "unsaved" : "saved"
            }
            saving={isSaving}
            savedAt={base.shipping.savedAt}
            savedBy={base.shipping.savedBy}
            onDiscard={discard}
          />
        )}
      </form>
    </FormProvider>
  );
}

function ReturnSummary({
  field,
  dir,
  readOnly,
}: {
  field: "returnSummaryAr" | "returnSummaryEn";
  dir: "rtl" | "ltr";
  readOnly: boolean;
}) {
  const t = useTranslations("dashboard.store.shipping");
  const { num } = useLocale();
  const {
    control,
    register,
    formState: { errors },
  } = useFormContext<ShippingValues>();
  const length = useWatch({ control, name: field }).trim().length;
  const error = errors[field]?.message;
  const counter = t("returnSummaryCounter", { count: num(length), max: num(LIMITS.returnSummary) });

  return (
    <div className="grid gap-1.5">
      <TextArea
        {...register(field)}
        readOnly={readOnly}
        dir={dir}
        lang={dir === "rtl" ? "ar" : "en"}
        label={t(field)}
        hint={counter}
        error={error}
      />
      {error && <p className="text-body-sm text-ink-muted">{counter}</p>}
    </div>
  );
}

type T = ReturnType<typeof useTranslations<"dashboard.store.shipping">>;

/** What she typed against what is saved now, for the conflict panel. */
function differences(
  mine: ShippingValues,
  latest: ShippingValues,
  t: T,
  lang: string,
): Difference[] {
  const list: Difference[] = [];
  const add = (field: string, a: string, b: string) => {
    if (latin(a) !== latin(b)) list.push({ field, mine: a, latest: b });
  };
  add(t("lowStock"), mine.lowStockThreshold, latest.lowStockThreshold);
  add(t("freeShipping"), mine.freeShippingThreshold, latest.freeShippingThreshold);
  add(t("maxOrderTotal"), mine.maxOrderTotal, latest.maxOrderTotal);
  add(t("maxOpenOrders"), mine.maxOpenOrders, latest.maxOpenOrders);

  for (const field of ["returnSummaryAr", "returnSummaryEn"] as const) {
    if (mine[field].trim() !== latest[field].trim()) {
      list.push({ field: t(field), mine: mine[field], latest: latest[field] });
    }
  }

  const nameOf = (row: ShippingValues["governorates"][number]) =>
    lang === "ar" ? row.nameAr : row.nameEn;
  for (const row of mine.governorates) {
    const other = latest.governorates.find(({ id }) => id === row.id);
    if (!other) continue;
    const days = (r: typeof row) =>
      latin(r.deliveryDaysMin) ? `${r.deliveryDaysMin} ${t("to")} ${r.deliveryDaysMax}` : "";
    add(`${nameOf(row)}: ${t("fee")}`, row.shippingFee, other.shippingFee);
    add(`${nameOf(row)}: ${t("days")}`, days(row), days(other));
    if (row.isActive !== other.isActive) {
      list.push({
        field: `${nameOf(row)}: ${t("delivery")}`,
        mine: t(row.isActive ? "available" : "stopped"),
        latest: t(other.isActive ? "available" : "stopped"),
      });
    }
  }

  const order = (values: ShippingValues) =>
    values.governorates.map(nameOf).join(lang === "ar" ? "، " : ", ");
  if (order(mine) !== order(latest)) {
    list.push({ field: t("order"), mine: order(mine), latest: order(latest) });
  }
  return list;
}
