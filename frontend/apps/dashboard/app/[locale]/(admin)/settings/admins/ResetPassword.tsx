"use client";

import { useApi } from "@dar-khadija/api-client";
import { Alert, Button, Modal } from "@dar-khadija/ui";
import { useTranslations } from "next-intl";
import { type SubmitEvent, useRef, useState } from "react";
import { FormError } from "@/components/FormError";
import { useToast } from "@/components/ToastProvider";
import { createTemporaryPassword } from "@/lib/password";
import type { OpenDialog } from "@/lib/use-dialog-state";
import { errorCode, useErrorText } from "@/lib/use-error-text";
import { useRefresh } from "@/lib/use-refresh";
import type { Admin } from "./admin";
import { TemporaryPassword } from "./TemporaryPassword";

const isPasswordRefused = (error: unknown) => errorCode(error).startsWith("PASSWORD_");

export function ResetPassword({ admin, dialog }: { admin: Admin; dialog: OpenDialog }) {
  const t = useTranslations("dashboard.admins.reset");
  return (
    <Modal open={dialog.open} onClose={dialog.close} title={t("title", { name: admin.fullName })}>
      <ResetForm admin={admin} onClose={dialog.close} />
    </Modal>
  );
}

function ResetForm({ admin, onClose }: { admin: Admin; onClose: () => void }) {
  const t = useTranslations("dashboard");
  const name = admin.fullName;
  const errorText = useErrorText();
  const toast = useToast();
  const refresh = useRefresh();
  const [password, setPassword] = useState(createTemporaryPassword);
  const field = useRef<HTMLInputElement>(null);
  const reset = useApi().useMutation("post", "/api/v1/admin/users/{id}/reset-password", {
    onSuccess: () => {
      refresh.admins();
      toast("success", t("admins.reset.done", { name }));
      onClose();
    },
    onError: (error) => {
      if (isPasswordRefused(error)) field.current?.focus();
    },
  });
  const passwordRefused = reset.isError && isPasswordRefused(reset.error);

  function submit(event: SubmitEvent) {
    event.preventDefault();
    reset.mutate({ params: { path: { id: admin.id } }, body: { temporaryPassword: password } });
  }

  return (
    <form noValidate onSubmit={submit} className="grid gap-5">
      <p className="text-ink-muted">{t("admins.reset.lead")}</p>
      {!passwordRefused && <FormError error={reset.error} />}
      <TemporaryPassword
        ref={field}
        value={password}
        onChange={(value) => {
          setPassword(value);
          if (reset.isError) reset.reset();
        }}
        error={passwordRefused ? errorText(reset.error) : undefined}
      />
      <Alert tone="warning">{t("admins.reset.warning", { name })}</Alert>
      <div className="flex flex-wrap justify-end gap-3">
        <Button variant="ghost" onClick={onClose}>
          {t("common.cancel")}
        </Button>
        <Button type="submit" loading={reset.isPending}>
          {t("admins.reset.submit")}
        </Button>
      </div>
    </form>
  );
}
