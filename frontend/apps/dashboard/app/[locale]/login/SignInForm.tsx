"use client";

import { useApi } from "@dar-khadija/api-client";
import { Button, Icon, TextField } from "@dar-khadija/ui";
import { zodResolver } from "@hookform/resolvers/zod";
import { KeyRound, Lock } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { AuthTitle } from "@/components/auth/AuthTitle";
import { LockoutNotice } from "@/components/auth/LockoutNotice";
import { FormError } from "@/components/FormError";
import { safeReturnPath } from "@/lib/auth/return-path";
import { useLockout } from "@/lib/auth/use-lockout";
import { useSignIn } from "@/lib/auth/use-sign-in";
import { errorCode } from "@/lib/use-error-text";
import { z } from "@/lib/zod";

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
  const email = useWatch({ control: form.control, name: "email" });
  const { errors } = form.formState;
  const { lockout, update } = useLockout();
  const [lockedEmail, setLockedEmail] = useState("");
  // Only that account waits: another admin may sign in here meanwhile.
  const mustWait = Boolean(lockout?.secondsLeft) && sameEmail(email, lockedEmail);

  const submit = form.handleSubmit((values) =>
    login.mutateAsync({ body: values }).then(
      (response) => {
        const next = new URLSearchParams(window.location.search).get("next");
        proceed(response, values.email, safeReturnPath(next, locale));
      },
      (error: unknown) => {
        update(error);
        setLockedEmail(values.email);
        if (!["AUTH_LOCKED", "AUTH_INVALID_CREDENTIALS"].includes(errorCode(error))) return;
        form.resetField("password");
        if (errorCode(error) === "AUTH_INVALID_CREDENTIALS") {
          form.setError("password", { message: t("signIn.passwordAgain") }, { shouldFocus: true });
        }
      },
    ),
  );

  return (
    <>
      {lockout ? (
        <AuthTitle key="locked" takesFocus icon={Lock} title={t("signIn.lockedTitle")}>
          {t("signIn.lockedLead")}
        </AuthTitle>
      ) : (
        <AuthTitle title={t("signIn.title")}>{t("signIn.lead")}</AuthTitle>
      )}
      <LockoutNotice lockout={lockout}>{t("signIn.lockedNotYou")}</LockoutNotice>
      {!lockout && <FormError error={login.error} />}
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
          disabled={mustWait}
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

/** As the API compares them. */
const sameEmail = (one: string, other: string) =>
  one.trim().toLowerCase() === other.trim().toLowerCase();
