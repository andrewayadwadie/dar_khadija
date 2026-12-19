"use client";

import { useApi } from "@dar-khadija/api-client";
import { Alert, Skeleton, TextField, useLocale } from "@dar-khadija/ui";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { Controller, useWatch } from "react-hook-form";
import { Card } from "@/components/Card";
import { FormError } from "@/components/FormError";
import { ImageField } from "@/components/ImageField";
import { LoadError } from "@/components/PageGuard";
import { useToast } from "@/components/ToastProvider";
import { storefrontUrl } from "@/lib/storefront";
import { mergeFields, useSettingsForm } from "@/lib/use-settings-form";
import { Conflict } from "../Conflict";
import { useReadOnly } from "../read-only";
import { SaveBar } from "../SaveBar";
import {
  type AdminSettings,
  type SeoValues,
  seoSchema,
  textFields,
  toRequest,
  toValues,
} from "./seo";

const SETTINGS = "/api/v1/admin/settings";

export function SeoTab() {
  const t = useTranslations("dashboard.common");
  const { data: settings, isError, refetch } = useApi().useQuery("get", SETTINGS);

  if (settings) return <SeoForm settings={settings} />;
  if (isError) return <LoadError onRetry={() => void refetch()} />;
  return (
    <div role="status" aria-label={t("loading")} className="grid gap-6">
      <Skeleton className="h-200 rounded-lg!" />
      <Skeleton className="h-60 rounded-lg!" />
    </div>
  );
}

function SeoForm({ settings }: { settings: AdminSettings }) {
  const t = useTranslations("dashboard.store.seo");
  const tStore = useTranslations("dashboard.store");
  const { num } = useLocale();
  const readOnly = useReadOnly();
  const toast = useToast();
  const api = useApi();
  const queryClient = useQueryClient();
  const query = api.queryOptions("get", SETTINGS);
  const { mutateAsync } = api.useMutation("put", "/api/v1/admin/settings/seo");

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
  } = useSettingsForm<SeoValues, AdminSettings>({
    saved: settings,
    versionOf: ({ seo }) => seo.version,
    toValues,
    resolver: zodResolver(seoSchema(tStore, num)),
    save: (values, version) => mutateAsync({ body: toRequest(values, version) }),
    loadLatest: () => queryClient.fetchQuery({ ...query, staleTime: 0 }),
    merge: mergeFields,
    onSaved(saved) {
      queryClient.setQueryData(query.queryKey, saved);
      toast("success", tStore("saved"));
    },
  });

  const { errors } = form.formState;
  const values = useWatch({ control: form.control }) as SeoValues;

  function differences(latest: SeoValues) {
    const fields = [
      ...textFields.map(({ name, lang }) => ({ name, label: t(name), ltr: lang === "en" })),
      { name: "defaultImageUrl" as const, label: t("image"), ltr: true },
    ];
    return fields
      .filter(({ name }) => (values[name] ?? "") !== (latest[name] ?? ""))
      .map(({ name, label, ltr }) => ({
        field: label,
        mine: values[name] ?? "",
        latest: latest[name] ?? "",
        ltr,
      }));
  }

  return (
    <form noValidate onSubmit={submit} className="grid grid-cols-1 gap-6">
      {conflict && (
        <Conflict
          savedAt={conflict.seo.savedAt}
          savedBy={conflict.seo.savedBy}
          differences={differences(toValues(conflict))}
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

      <Card title={t("title")} lead={t("lead")}>
        <div className="grid gap-x-6 gap-y-5 md:grid-cols-2">
          {textFields.map(({ name, lang, max }) => (
            <TextField
              key={name}
              {...form.register(name)}
              readOnly={readOnly}
              label={t(name)}
              hint={tStore("counter", { count: num(values[name].trim().length), max: num(max) })}
              error={errors[name]?.message}
              lang={lang}
              dir={lang === "ar" ? "rtl" : "ltr"}
            />
          ))}
        </div>
        <Controller
          control={form.control}
          name="defaultImageUrl"
          render={({ field, fieldState }) => (
            <ImageField
              label={t("image")}
              hint={t("imageHint")}
              placeholder={t("imagePlaceholder")}
              value={field.value}
              onChange={(url) => field.onChange(url)}
              error={fieldState.error?.message}
              readOnly={readOnly}
              className="w-full max-w-140"
            />
          )}
        />
      </Card>

      <Card title={t("preview")}>
        <SearchResult values={values} />
      </Card>

      {!readOnly && (
        <SaveBar
          state={conflict ? "conflict" : errorCount > 0 ? "errors" : isDirty ? "unsaved" : "saved"}
          saving={isSaving}
          savedAt={base.seo.savedAt}
          savedBy={base.seo.savedBy}
          onDiscard={discard}
        />
      )}
    </form>
  );
}

/** About how a search engine shows the store, in the dashboard's language. */
function SearchResult({ values }: { values: SeoValues }) {
  const t = useTranslations("dashboard.store.seo");
  const { lang } = useLocale();
  const suffix = lang === "ar" ? "Ar" : "En";
  const title = values[`title${suffix}`].trim();
  const description = values[`description${suffix}`].trim();

  return (
    <div className="grid w-full max-w-160 gap-1.5 rounded-md border border-line p-5 wrap-anywhere">
      <p className="text-body-sm text-ink">
        <bdi dir="ltr">{`${new URL(storefrontUrl).host} › ${lang}`}</bdi>
      </p>
      <p className={title ? "text-title text-accent-text" : "text-title text-ink-muted"}>
        {title || t("previewTitle")}
      </p>
      <p className="text-label font-normal text-ink-muted">
        {description || t("previewDescription")}
      </p>
    </div>
  );
}
