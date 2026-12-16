"use client";

import { useApi } from "@dar-khadija/api-client";
import { Alert, Button, Icon, TextField } from "@dar-khadija/ui";
import { zodResolver } from "@hookform/resolvers/zod";
import { KeyRound, Lock } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useForm, useWatch } from "react-hook-form";
import { z } from "zod";
import { AuthTitle } from "@/components/auth/AuthTitle";
import { FormError } from "@/components/FormError";
import { safeReturnPath } from "@/lib/auth/return-path";
import { useSignIn } from "@/lib/auth/use-sign-in";
import { errorCode } from "@/lib/use-error-text";

export function SignInForm() {
  const t = useTranslations("dashboard.auth");
  const locale = useLocale();
  const proceed = useSignIn();
  const login = useApi().useMutation("post", "/api/v1/admin/auth/login");
  const form = useForm({
    resolver: zodResolver(
      z.object({
        email: z.email(t("signIn.emailInvalid")),
        password: z.string().min(1, t("signIn.passwordNeeded")),
      }),
    ),
    defaultValues: { email: "", password: "" },
  });
  const password = useWatch({ control: form.control, name: "password" });
  const { errors } = form.formState;
  const locked = login.isError && errorCode(login.error) === "AUTH_LOCKED";

  const submit = form.handleSubmit((values) =>
    login.mutateAsync({ body: values }).then(
      (response) => {
        const next = new URLSearchParams(window.location.search).get("next");
        proceed(response, values.email, safeReturnPath(next, locale));
      },
      (error: unknown) => {
        if (!["AUTH_LOCKED", "AUTH_INVALID_CREDENTIALS"].includes(errorCode(error))) return;
        form.resetField("password");
        if (errorCode(error) === "AUTH_INVALID_CREDENTIALS") {
          form.setError(
            "password",
            { message: t("signIn.passwordAgain") },
            { shouldFocus: true },
          );
        }
      },
    ),
  );

  return (
    <>
      {locked ? (
        <AuthTitle icon={Lock} title={t("signIn.lockedTitle")}>
          {t("signIn.lockedLead")}
        </AuthTitle>
      ) : (
        <AuthTitle title={t("signIn.title")}>{t("signIn.lead")}</AuthTitle>
      )}
      {locked ? (
        <Alert tone="warning" title={t("signIn.lockedWait")}>
          {t("signIn.lockedNotYou")}
        </Alert>
      ) : (
        <FormError error={login.error} />
      )}
      {/* Without JavaScript the browser must not put the password in the address. */}
      <form method="post" noValidate onSubmit={submit} className="grid gap-4">
        <TextField
          {...form.register("email")}
          type="email"
          label={t("email")}
          autoComplete="username"
          error={errors.email?.message}
        />
        <TextField
          {...form.register("password")}
          type="password"
          label={t("password")}
          autoComplete="current-password"
          error={errors.password?.message}
        />
        <Button
          type="submit"
          size="lg"
          block
          loading={login.isPending || login.isSuccess}
          disabled={locked && !password}
          className="mt-2"
        >
          {t("signIn.submit")}
        </Button>
      </form>
      <p className="flex items-start gap-2 text-body-sm text-ink-muted">
        <Icon name={KeyRound} size={18} />
        {t("signIn.forgot")}
      </p>
    </>
  );
}
