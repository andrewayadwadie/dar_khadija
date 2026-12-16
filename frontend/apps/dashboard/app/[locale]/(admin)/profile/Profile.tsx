"use client";

import { type components, useApi } from "@dar-khadija/api-client";
import type { Locale } from "@dar-khadija/i18n";
import { switchLocalePath } from "@dar-khadija/i18n/routing";
import { Avatar, Button, Skeleton, TextField, theme } from "@dar-khadija/ui";
import { zodResolver } from "@hookform/resolvers/zod";
import { useLocale, useTranslations } from "next-intl";
import { Controller, useForm } from "react-hook-form";
import { z } from "zod";
import { Card } from "@/components/Card";
import { Choices } from "@/components/Choices";
import { FormError } from "@/components/FormError";
import { LoadError } from "@/components/PageGuard";
import { PageHeader } from "@/components/PageHeader";
import { RoleBadge } from "@/components/RoleBadge";
import { useToast } from "@/components/ToastProvider";
import { usePermissions } from "@/lib/auth/use-permissions";
import { nameSchema } from "@/lib/name-schema";
import { saveLocale, themeChoice } from "@/lib/preferences";
import { useRefresh } from "@/lib/use-refresh";
import { PasswordCard } from "./PasswordCard";
import { SecurityCard } from "./SecurityCard";

type AdminProfile = components["schemas"]["AdminProfile"];

const FORM = "profile-form";

export function Profile() {
  const t = useTranslations("dashboard.profile");
  const { admin, isError, retry } = usePermissions();

  if (admin) return <ProfileOf admin={admin} />;
  return (
    <>
      <PageHeader title={t("title")} lead={t("lead")} />
      {isError ? (
        <LoadError onRetry={retry} />
      ) : (
        <div className="grid gap-6 lg:grid-cols-2">
          <Skeleton className="h-90 rounded-lg!" />
          <Skeleton className="h-90 rounded-lg!" />
        </div>
      )}
    </>
  );
}

function ProfileOf({ admin }: { admin: AdminProfile }) {
  const t = useTranslations("dashboard");
  const locale = useLocale();
  const toast = useToast();
  const refresh = useRefresh();
  const save = useApi().useMutation("put", "/api/v1/admin/auth/me");
  const form = useForm({
    resolver: zodResolver(
      z.object({
        fullName: nameSchema(useTranslations("dashboard.admins.form")),
        language: z.enum(["ar", "en"]),
        theme: z.enum(["light", "dark", "system"]),
      }),
    ),
    defaultValues: {
      fullName: admin.fullName,
      language: (admin.preferredLocale ?? locale) as Locale,
      theme: themeChoice(admin.preferredTheme),
    },
  });

  const submit = form.handleSubmit((values) =>
    save.mutate(
      {
        body: {
          fullName: values.fullName,
          preferredLocale: values.language,
          preferredTheme: values.theme === "system" ? null : values.theme,
        },
      },
      {
        onSuccess: (saved) => {
          refresh.setMe(saved);
          refresh.admins();
          theme.set(values.theme);
          toast("success", t("profile.saved"));
          saveLocale(values.language);
          if (values.language !== locale) {
            window.location.assign(switchLocalePath(window.location.pathname, values.language));
          }
        },
      },
    ),
  );

  return (
    <>
      <PageHeader
        title={t("profile.title")}
        lead={t("profile.lead")}
        action={
          <Button type="submit" form={FORM} loading={save.isPending}>
            {t("profile.save")}
          </Button>
        }
      />
      <FormError error={save.error} />
      <div className="grid items-start gap-6 lg:grid-cols-2">
        <form id={FORM} noValidate onSubmit={submit} className="grid gap-6">
          <Card title={t("profile.personal")}>
            <div className="flex items-center gap-3.5">
              <Avatar name={admin.fullName} size="lg" />
              <div className="grid min-w-0 justify-items-start gap-1">
                <p className="max-w-full truncate text-title-lg text-ink">{admin.fullName}</p>
                <RoleBadge role={admin.role} />
              </div>
            </div>
            <TextField
              {...form.register("fullName")}
              label={t("admins.form.name")}
              autoComplete="name"
              error={form.formState.errors.fullName?.message}
            />
            <TextField
              type="email"
              label={t("auth.email")}
              hint={t("profile.emailHint")}
              value={admin.email}
              readOnly
            />
          </Card>
          <Card title={t("profile.preferences")}>
            <Controller
              control={form.control}
              name="language"
              render={({ field }) => (
                <Choices
                  label={t("profile.language")}
                  look="bar"
                  options={[
                    { value: "ar", label: "العربية", lang: "ar" },
                    { value: "en", label: "English", lang: "en" },
                  ]}
                  value={field.value}
                  onChange={field.onChange}
                />
              )}
            />
            <Controller
              control={form.control}
              name="theme"
              render={({ field }) => (
                <Choices
                  label={t("profile.theme")}
                  look="chips"
                  options={(["light", "dark", "system"] as const).map((value) => ({
                    value,
                    label: t(`profile.${value}`),
                  }))}
                  value={field.value}
                  onChange={field.onChange}
                />
              )}
            />
          </Card>
        </form>
        <div className="grid gap-6">
          <PasswordCard email={admin.email} />
          <SecurityCard twoFactorEnabled={admin.twoFactorEnabled} />
        </div>
      </div>
    </>
  );
}
