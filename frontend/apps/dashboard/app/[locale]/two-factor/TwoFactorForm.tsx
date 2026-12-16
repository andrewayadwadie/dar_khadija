"use client";

import { useApi } from "@dar-khadija/api-client";
import { Alert, Button, CodeInput, TextField } from "@dar-khadija/ui";
import { KeyRound, Smartphone } from "lucide-react";
import { useTranslations } from "next-intl";
import { type SubmitEvent, useState } from "react";
import { AuthTitle } from "@/components/auth/AuthTitle";
import { BackToSignIn } from "@/components/auth/BackToSignIn";
import { FormError } from "@/components/FormError";
import { CODE_LENGTH } from "@/lib/auth/code";
import type { UnfinishedSignIn } from "@/lib/auth/session";
import { useSignIn } from "@/lib/auth/use-sign-in";
import { useUnfinishedSignIn } from "@/lib/auth/use-unfinished-sign-in";

export function TwoFactorForm() {
  const signIn = useUnfinishedSignIn("TwoFactorCode");
  const [withRecoveryCode, setWithRecoveryCode] = useState(false);

  if (!signIn) return null;
  return withRecoveryCode ? (
    <RecoveryCodeForm signIn={signIn} onUseApp={() => setWithRecoveryCode(false)} />
  ) : (
    <AppCodeForm signIn={signIn} onUseRecoveryCode={() => setWithRecoveryCode(true)} />
  );
}

function useVerify(signIn: UnfinishedSignIn) {
  const proceed = useSignIn();
  return useApi().useMutation("post", "/api/v1/admin/auth/2fa", {
    onSuccess: (response) => proceed(response, signIn.email, signIn.returnTo),
  });
}

function AppCodeForm({
  signIn,
  onUseRecoveryCode,
}: {
  signIn: UnfinishedSignIn;
  onUseRecoveryCode: () => void;
}) {
  const t = useTranslations("dashboard.auth.code");
  const verify = useVerify(signIn);
  const [code, setCode] = useState("");
  const [incomplete, setIncomplete] = useState(false);

  function submit(event: SubmitEvent) {
    event.preventDefault();
    setIncomplete(code.length < CODE_LENGTH);
    if (code.length < CODE_LENGTH) return;
    verify.mutate(
      { body: { challengeToken: signIn.challengeToken, code } },
      { onError: () => setCode("") },
    );
  }

  return (
    <>
      <AuthTitle icon={Smartphone} title={t("title")}>
        {t.rich("lead", { email: () => <bdi dir="ltr">{signIn.email}</bdi> })}
      </AuthTitle>
      <FormError error={verify.error} />
      <form method="post" noValidate onSubmit={submit} className="grid gap-6">
        <CodeInput
          label={t("label")}
          hint={t("hint")}
          error={incomplete ? t("needed") : undefined}
          value={code}
          onChange={setCode}
          autoFocus
        />
        <Button type="submit" size="lg" block loading={verify.isPending || verify.isSuccess}>
          {t("submit")}
        </Button>
      </form>
      <div className="flex flex-wrap justify-between gap-3">
        <Button variant="link" onClick={onUseRecoveryCode}>
          {t("useRecovery")}
        </Button>
        <BackToSignIn />
      </div>
    </>
  );
}

function RecoveryCodeForm({
  signIn,
  onUseApp,
}: {
  signIn: UnfinishedSignIn;
  onUseApp: () => void;
}) {
  const t = useTranslations("dashboard.auth.recovery");
  const verify = useVerify(signIn);
  const [code, setCode] = useState("");
  const [empty, setEmpty] = useState(false);

  function submit(event: SubmitEvent) {
    event.preventDefault();
    setEmpty(!code.trim());
    if (!code.trim()) return;
    verify.mutate({ body: { challengeToken: signIn.challengeToken, recoveryCode: code.trim() } });
  }

  return (
    <>
      <AuthTitle icon={KeyRound} title={t("title")}>
        {t("lead")}
      </AuthTitle>
      <FormError error={verify.error} />
      <form method="post" noValidate onSubmit={submit} className="grid gap-6">
        <TextField
          label={t("label")}
          hint={t("hint")}
          error={empty ? t("needed") : undefined}
          value={code}
          onChange={(event) => setCode(event.target.value)}
          dir="ltr"
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          autoFocus
        />
        <Alert>{t("after")}</Alert>
        <Button type="submit" size="lg" block loading={verify.isPending || verify.isSuccess}>
          {useTranslations("dashboard.auth.signIn")("submit")}
        </Button>
      </form>
      <div className="flex flex-wrap justify-between gap-3">
        <Button variant="link" onClick={onUseApp}>
          {t("useApp")}
        </Button>
        <BackToSignIn />
      </div>
    </>
  );
}
