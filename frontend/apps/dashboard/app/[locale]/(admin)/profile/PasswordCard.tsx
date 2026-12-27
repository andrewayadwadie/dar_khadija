"use client";

import { type components, useApi } from "@dar-khadija/api-client";
import { formatShortDate } from "@dar-khadija/i18n";
import { Button, TextField } from "@dar-khadija/ui";
import { zodResolver } from "@hookform/resolvers/zod";
import { useLocale, useTranslations } from "next-intl";
import { useForm } from "react-hook-form";
import { Card } from "@/components/Card";
import { FormError } from "@/components/FormError";
import { useToast } from "@/components/ToastProvider";
import { MIN_PASSWORD } from "@/lib/password";
import { errorCode, useErrorText } from "@/lib/use-error-text";
import { useRefresh } from "@/lib/use-refresh";
import { z } from "@/lib/zod";

export function PasswordCard({ admin }: { admin: components["schemas"]["AdminProfile"] }) {
  const t = useTranslations("dashboard");
  const locale = useLocale();
  const refresh = useRefresh();
  const errorText = useErrorText();
  const toast = useToast();
  const change = useApi().useMutation("put", "/api/v1/admin/auth/password");
  const form = useForm({
    resolver: zodResolver(
      z
        .object({
          current: z.string().min(1, t("auth.signIn.passwordNeeded")),
          next: z.string().min(MIN_PASSWORD, t("errors.PASSWORD_TOO_SHORT")),
          again: z.string(),
        })
        .refine(({ next, again }) => next === again, {
          path: ["again"],
          message: t("password.mismatch"),
        }),
    ),
    defaultValues: { current: "", next: "", again: "" },
  });
  const { errors } = form.formState;
  const refused = errorCode(change.error);
  const field =
    refused === "AUTH_PASSWORD_WRONG" ? "current" : refused.startsWith("PASSWORD_") ? "next" : null;

  const submit = form.handleSubmit(({ current, next }) =>
    change.mutate(
      { body: { currentPassword: current, newPassword: next } },
      {
        onSuccess: () => {
          form.reset();
          refresh.me();
          refresh.sessions(); // The others ended with it.
          toast("success", t("profile.passwordChanged"));
        },
      },
    ),
  );
  const errorOf = (name: "current" | "next" | "again") =>
    errors[name]?.message ?? (field === name ? errorText(change.error) : undefined);

  return (
    <Card title={t("auth.password")}>
      {admin.passwordChangedAt && (
        <p className="text-body-sm text-ink-muted">
          {t("profile.passwordChangedOn", {
            date: formatShortDate(admin.passwordChangedAt, locale),
          })}
        </p>
      )}
      {!field && <FormError error={change.error} />}
      <form noValidate onSubmit={submit} onChange={() => change.reset()} className="grid gap-4">
        <input type="text" autoComplete="username" value={admin.email} readOnly hidden />
        <TextField
          {...form.register("current")}
          type="password"
          label={t("password.current")}
          autoComplete="current-password"
          error={errorOf("current")}
        />
        <TextField
          {...form.register("next")}
          type="password"
          label={t("password.new")}
          autoComplete="new-password"
          hint={t("password.hint")}
          error={errorOf("next")}
        />
        <TextField
          {...form.register("again")}
          type="password"
          label={t("password.confirmNew")}
          autoComplete="new-password"
          error={errorOf("again")}
        />
        <div>
          <Button type="submit" variant="secondary" loading={change.isPending}>
            {t("profile.changePassword")}
          </Button>
        </div>
      </form>
    </Card>
  );
}
