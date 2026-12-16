"use client";

import { useApi } from "@dar-khadija/api-client";
import { Alert, Button, cx, Icon, TextField } from "@dar-khadija/ui";
import { useTranslations } from "next-intl";
import { type SubmitEvent, useState } from "react";
import { AuthTitle } from "@/components/auth/AuthTitle";
import { BackToSignIn } from "@/components/auth/BackToSignIn";
import { PasswordStrength } from "@/components/auth/PasswordStrength";
import { FormError } from "@/components/FormError";
import type { UnfinishedSignIn } from "@/lib/auth/session";
import { useSignIn } from "@/lib/auth/use-sign-in";
import { useUnfinishedSignIn } from "@/lib/auth/use-unfinished-sign-in";
import { MIN_PASSWORD } from "@/lib/password";
import { errorCode } from "@/lib/use-error-text";

export function NewPasswordForm() {
  const signIn = useUnfinishedSignIn("NewPassword");
  return signIn && <Form signIn={signIn} />;
}

/** The rules are always in view, so they take the place of messages under the fields. */
function Form({ signIn }: { signIn: UnfinishedSignIn }) {
  const t = useTranslations("dashboard");
  const proceed = useSignIn();
  const save = useApi().useMutation("post", "/api/v1/admin/auth/password/first", {
    onSuccess: (response) => proceed(response, signIn.email, signIn.returnTo),
  });
  const [password, setPassword] = useState("");
  const [again, setAgain] = useState("");
  const [tried, setTried] = useState(false);

  const longEnough = password.length >= MIN_PASSWORD;
  const matches = password !== "" && password === again;
  // Only the API has the list of common passwords.
  const tooCommon = errorCode(save.error) === "PASSWORD_TOO_COMMON";

  function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    setTried(true);
    if (!longEnough || !matches) {
      const field = event.currentTarget.elements.namedItem(longEnough ? "confirm" : "password");
      if (field instanceof HTMLElement) field.focus();
      return;
    }
    save.mutate({ body: { challengeToken: signIn.challengeToken, newPassword: password } });
  }

  return (
    <>
      <Alert title={t("auth.newPassword.noticeTitle")}>{t("auth.newPassword.notice")}</Alert>
      <AuthTitle title={t("auth.newPassword.title")}>{t("auth.newPassword.lead")}</AuthTitle>
      <FormError error={save.error} />
      <form method="post" noValidate onSubmit={submit} className="grid gap-4">
        {/* Lets password managers save the new password under the right account. */}
        <input type="text" autoComplete="username" value={signIn.email} readOnly hidden />
        <TextField
          name="password"
          type="password"
          label={t("password.new")}
          autoComplete="new-password"
          value={password}
          onChange={(event) => {
            setPassword(event.target.value);
            if (save.isError) save.reset();
          }}
          aria-describedby="password-rules"
          aria-invalid={(tried && !longEnough) || tooCommon}
        />
        <PasswordStrength password={password} />
        <TextField
          name="confirm"
          type="password"
          label={t("password.confirm")}
          autoComplete="new-password"
          value={again}
          onChange={(event) => setAgain(event.target.value)}
          aria-describedby="password-rules"
          aria-invalid={tried && !matches}
        />
        <ul id="password-rules" className="grid gap-1.5">
          <Rule met={longEnough} failed={tried && !longEnough}>
            {t("password.ruleLength")}
          </Rule>
          <Rule met={false} failed={tooCommon}>
            {t("password.ruleCommon")}
          </Rule>
          <Rule met={matches} failed={tried && !matches}>
            {t("password.ruleMatch")}
          </Rule>
        </ul>
        <Button
          type="submit"
          size="lg"
          block
          loading={save.isPending || save.isSuccess}
          className="mt-2"
        >
          {t("auth.newPassword.submit")}
        </Button>
      </form>
      <BackToSignIn />
    </>
  );
}

function Rule({ met, failed, children }: { met: boolean; failed: boolean; children: string }) {
  const t = useTranslations("dashboard.password");

  return (
    <li
      className={cx(
        "flex items-center gap-2 text-body-sm",
        failed ? "text-danger" : met ? "text-ink" : "text-ink-muted",
      )}
    >
      {met || failed ? (
        <Icon
          name={met ? "check" : "close"}
          size={16}
          label={t(met ? "met" : "notMet")}
          className={met ? "text-success" : undefined}
        />
      ) : (
        <span aria-hidden className="mx-1 size-2 rounded-full bg-line-strong" />
      )}
      {children}
    </li>
  );
}
