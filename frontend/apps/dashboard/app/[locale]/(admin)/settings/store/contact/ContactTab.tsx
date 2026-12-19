"use client";

import { type components, useApi } from "@dar-khadija/api-client";
import { Alert, Skeleton, TextField, useLocale, useSocialName } from "@dar-khadija/ui";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { FormProvider } from "react-hook-form";
import { Card } from "@/components/Card";
import { FormError } from "@/components/FormError";
import { LoadError } from "@/components/PageGuard";
import { useToast } from "@/components/ToastProvider";
import { useSettingsForm } from "@/lib/use-settings-form";
import { Conflict } from "../Conflict";
import { useReadOnly } from "../read-only";
import { SaveBar } from "../SaveBar";
import {
  type ContactValues,
  contactSchema,
  differences,
  merge,
  toRequest,
  toValues,
} from "./contact";
import { PhonesCard } from "./PhonesCard";
import { SocialLinksCard } from "./SocialLinksCard";

const SETTINGS = "/api/v1/admin/settings";

export function ContactTab() {
  const t = useTranslations("dashboard.common");
  const { data: settings, isError, refetch } = useApi().useQuery("get", SETTINGS);

  if (settings) return <ContactForm settings={settings} />;
  if (isError) return <LoadError onRetry={() => void refetch()} />;
  return (
    <div role="status" aria-label={t("loading")} className="grid gap-6">
      <Skeleton className="h-100 rounded-lg!" />
      <Skeleton className="h-72 rounded-lg!" />
    </div>
  );
}

function ContactForm({ settings }: { settings: components["schemas"]["AdminSettings"] }) {
  const t = useTranslations("dashboard.store.contact");
  const { num } = useLocale();
  const tStore = useTranslations("dashboard.store");
  const nameOf = useSocialName();
  const readOnly = useReadOnly();
  const toast = useToast();
  const api = useApi();
  const queryClient = useQueryClient();
  const query = api.queryOptions("get", SETTINGS);
  const { mutateAsync } = api.useMutation("put", "/api/v1/admin/settings/contact");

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
  } = useSettingsForm({
    saved: settings,
    versionOf: ({ contact }) => contact.version,
    toValues,
    resolver: zodResolver(contactSchema(t, num)),
    save: (values, version) => mutateAsync({ body: toRequest(values, version) }),
    loadLatest: () => queryClient.fetchQuery({ ...query, staleTime: 0 }),
    merge,
    onSaved(saved) {
      queryClient.setQueryData(query.queryKey, saved);
      toast("success", tStore("saved"));
    },
  });

  const { register, formState } = form;
  const { errors } = formState;
  const field = (name: Exclude<keyof ContactValues, "phones" | "socialLinks" | "newLink">) => ({
    ...register(name),
    error: errors[name]?.message,
    readOnly,
  });
  const state = conflict ? "conflict" : errorCount > 0 ? "errors" : isDirty ? "unsaved" : "saved";

  return (
    <FormProvider {...form}>
      <form noValidate onSubmit={submit} className="grid grid-cols-1 gap-6">
        {conflict && (
          <Conflict
            savedAt={conflict.contact.savedAt}
            savedBy={conflict.contact.savedBy}
            differences={differences(form.getValues(), toValues(conflict), t, nameOf)}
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

        <Card title={t("details")} lead={t("detailsLead")}>
          {!base.contact.brandEmail && <Alert tone="warning">{t("brandEmailMissing")}</Alert>}
          <div className="grid gap-x-6 gap-y-5 md:grid-cols-2">
            <TextField
              {...field("brandEmail")}
              type="email"
              label={t("brandEmail")}
              hint={t("brandEmailHint")}
            />
            <TextField {...field("mapUrl")} type="url" label={t("mapUrl")} hint={t("mapUrlHint")} />
            <TextField {...field("addressAr")} label={t("addressAr")} lang="ar" dir="rtl" />
            <TextField {...field("addressEn")} label={t("addressEn")} lang="en" dir="ltr" />
            <TextField {...field("workingHoursAr")} label={t("hoursAr")} lang="ar" dir="rtl" />
            <TextField {...field("workingHoursEn")} label={t("hoursEn")} lang="en" dir="ltr" />
          </div>
        </Card>
        <PhonesCard />
        <SocialLinksCard />

        {!readOnly && (
          <SaveBar
            state={state}
            saving={isSaving}
            savedAt={base.contact.savedAt}
            savedBy={base.contact.savedBy}
            onDiscard={discard}
          />
        )}
      </form>
    </FormProvider>
  );
}
