"use client";

import { useApi } from "@dar-khadija/api-client";
import { Alert, AnnouncementBar, Skeleton, Switch, TextField, useLocale } from "@dar-khadija/ui";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useWatch } from "react-hook-form";
import { Card } from "@/components/Card";
import { FormError } from "@/components/FormError";
import { LoadError } from "@/components/PageGuard";
import { useToast } from "@/components/ToastProvider";
import { mergeFields, useSettingsForm } from "@/lib/use-settings-form";
import { Conflict } from "../Conflict";
import { useReadOnly } from "../read-only";
import { SaveBar } from "../SaveBar";
import {
  ANNOUNCEMENT_MAX,
  type AdminSettings,
  type AnnouncementValues,
  announcementSchema,
  toRequest,
  toValues,
} from "./announcement";

const SETTINGS = "/api/v1/admin/settings";

/** The width of the phone in the design. */
const PHONE_WIDTH = 390;

export function AnnouncementTab() {
  const t = useTranslations("dashboard.common");
  const { data: settings, isError, refetch } = useApi().useQuery("get", SETTINGS);

  if (settings) return <AnnouncementForm settings={settings} />;
  if (isError) return <LoadError onRetry={() => void refetch()} />;
  return (
    <div role="status" aria-label={t("loading")} className="grid gap-6">
      <Skeleton className="h-150 rounded-lg!" />
      <Skeleton className="h-60 rounded-lg!" />
    </div>
  );
}

const textFields = [
  { name: "textAr", lang: "ar", max: ANNOUNCEMENT_MAX.text },
  { name: "textEn", lang: "en", max: ANNOUNCEMENT_MAX.text },
] as const;

function AnnouncementForm({ settings }: { settings: AdminSettings }) {
  const t = useTranslations("dashboard.store.announcement");
  const tStore = useTranslations("dashboard.store");
  const { num } = useLocale();
  const readOnly = useReadOnly();
  const toast = useToast();
  const api = useApi();
  const queryClient = useQueryClient();
  const query = api.queryOptions("get", SETTINGS);
  const { mutateAsync } = api.useMutation("put", "/api/v1/admin/settings/announcement");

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
  } = useSettingsForm<AnnouncementValues, AdminSettings>({
    saved: settings,
    versionOf: ({ announcement }) => announcement.version,
    toValues,
    resolver: zodResolver(announcementSchema(tStore, num)),
    save: (values, version) => mutateAsync({ body: toRequest(values, version) }),
    loadLatest: () => queryClient.fetchQuery({ ...query, staleTime: 0 }),
    merge: mergeFields,
    onSaved(saved) {
      queryClient.setQueryData(query.queryKey, saved);
      toast("success", tStore("saved"));
    },
  });

  const { errors } = form.formState;
  const values = useWatch({ control: form.control }) as AnnouncementValues;

  function differences(latest: AnnouncementValues) {
    const shown = (name: keyof AnnouncementValues, value: AnnouncementValues[typeof name]) =>
      typeof value === "boolean" ? (value ? t("active") : "–") : value.replace("T", " ");
    const fields = [
      ...textFields.map(({ name, lang }) => ({ name, ltr: lang === "en" })),
      { name: "link" as const, ltr: true },
      { name: "isActive" as const, ltr: false },
      { name: "startsAt" as const, ltr: true },
      { name: "endsAt" as const, ltr: true },
    ];
    return fields
      .filter(({ name }) => values[name] !== latest[name])
      .map(({ name, ltr }) => ({
        field: t(name === "isActive" ? "active" : name),
        mine: shown(name, values[name]),
        latest: shown(name, latest[name]),
        ltr,
      }));
  }

  const hint = (name: (typeof textFields)[number]["name"], max: number) => {
    const count = tStore("counter", { count: num(values[name].trim().length), max: num(max) });
    return name === "textAr" ? `${count}. ${t("mobileNote")}` : count;
  };

  return (
    <form noValidate onSubmit={submit} className="grid grid-cols-1 gap-6">
      {conflict && (
        <Conflict
          savedAt={conflict.announcement.savedAt}
          savedBy={conflict.announcement.savedBy}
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

      <Card
        title={t("title")}
        lead={t("lead")}
        action={
          <Switch
            {...form.register("isActive")}
            disabled={readOnly}
            label={t("active")}
            className="gap-3"
          />
        }
      >
        <div className="grid gap-x-6 gap-y-5 md:grid-cols-2">
          {textFields.map(({ name, lang, max }) => (
            <TextField
              key={name}
              {...form.register(name)}
              readOnly={readOnly}
              label={t(name)}
              hint={hint(name, max)}
              error={errors[name]?.message}
              lang={lang}
              dir={lang === "ar" ? "rtl" : "ltr"}
            />
          ))}
          <TextField
            {...form.register("link")}
            readOnly={readOnly}
            label={t("link")}
            hint={t("linkHint")}
            error={errors.link?.message}
            dir="ltr"
            inputMode="url"
            autoComplete="off"
          />
          <div className="hidden md:block" />
          <TextField
            {...form.register("startsAt")}
            readOnly={readOnly}
            type="datetime-local"
            label={t("startsAt")}
            hint={t("datesHint")}
            error={errors.startsAt?.message}
          />
          <TextField
            {...form.register("endsAt")}
            readOnly={readOnly}
            type="datetime-local"
            label={t("endsAt")}
            hint={t("datesHint")}
            error={errors.endsAt?.message}
          />
        </div>
      </Card>

      <Card title={t("preview")} lead={t("previewLead")}>
        <Preview values={values} />
      </Card>

      {!readOnly && (
        <SaveBar
          state={conflict ? "conflict" : errorCount > 0 ? "errors" : isDirty ? "unsaved" : "saved"}
          saving={isSaving}
          savedAt={base.announcement.savedAt}
          savedBy={base.announcement.savedBy}
          onDiscard={discard}
        />
      )}
    </form>
  );
}

/**
 * The storefront's own bar, in the dashboard's language, at full width and at the width of a phone. It
 * cannot be clicked or focused: it only shows. Where the link leads is 005's to show.
 */
function Preview({ values }: { values: AnnouncementValues }) {
  const t = useTranslations("dashboard.store.announcement");
  const { lang, num } = useLocale();
  const text = values[lang === "ar" ? "textAr" : "textEn"].trim();

  if (!text) return <p className="text-body-sm text-ink-muted">{t("previewEmpty")}</p>;

  const bar = <AnnouncementBar>{text}</AnnouncementBar>;
  return (
    <div className="grid gap-4">
      {!values.isActive && <p className="text-body-sm text-ink-muted">{t("off")}</p>}
      <div inert className="overflow-hidden rounded-md">
        {bar}
      </div>
      <figure className="grid gap-2">
        <div
          inert
          style={{ maxWidth: PHONE_WIDTH }}
          className="w-full overflow-hidden rounded-md [&_span]:min-w-0 [&_span]:truncate"
        >
          {bar}
        </div>
        <figcaption className="text-body-sm text-ink-muted">
          {t("previewMobile", { width: num(PHONE_WIDTH) })}
        </figcaption>
      </figure>
    </div>
  );
}
