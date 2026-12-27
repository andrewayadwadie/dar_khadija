"use client";

import { type components, useApi } from "@dar-khadija/api-client";
import { formatNumber, formatShortDate } from "@dar-khadija/i18n";
import { Button, CodeInput, Icon, Modal } from "@dar-khadija/ui";
import { ShieldCheck } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { type ReactNode, type SubmitEvent, useState } from "react";
import { Card } from "@/components/Card";
import { FormError } from "@/components/FormError";
import { RecoveryCodes } from "@/components/RecoveryCodes";
import { TwoFactorBadge } from "@/components/RoleBadge";
import { useToast } from "@/components/ToastProvider";
import { CODE_LENGTH, RECOVERY_CODE_COUNT } from "@/lib/auth/code";
import { useSignOut } from "@/lib/auth/use-sign-out";
import { useRefresh } from "@/lib/use-refresh";
import { SessionsList } from "./SessionsList";

type Dialog = "newCodes" | "turnOff";

export function SecurityCard({ admin }: { admin: components["schemas"]["AdminProfile"] }) {
  const { twoFactorEnabled } = admin;
  const t = useTranslations("dashboard");
  const locale = useLocale();
  const { signOut, pending } = useSignOut();
  // The last dialog stays in the page while it closes; a new one starts empty.
  const [dialog, setDialog] = useState<{ kind: Dialog; open: boolean; visit: number }>();
  const open = (kind: Dialog) =>
    setDialog((last) => ({ kind, open: true, visit: (last?.visit ?? 0) + 1 }));
  const close = () => setDialog((last) => last && { ...last, open: false });

  return (
    <Card
      title={t("profile.security")}
      action={
        <Button
          variant="outline"
          size="sm"
          loading={pending}
          onClick={() => void signOut({ everywhere: true })}
        >
          {t("account.signOutEverywhere")}
        </Button>
      }
    >
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3 rounded-sm bg-surface-sunken p-4">
        <Icon name={ShieldCheck} className={twoFactorEnabled ? "text-success" : "text-ink-muted"} />
        <div className="min-w-50 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-label text-ink">{t("twoFactor.name")}</h3>
            <TwoFactorBadge enabled={twoFactorEnabled} />
          </div>
          <div className="text-body-sm text-ink-muted">
            {twoFactorEnabled ? (
              <>
                <p>
                  {admin.recoveryCodesLeft
                    ? t("profile.codesLeft", {
                        left: formatNumber(admin.recoveryCodesLeft, locale),
                        total: formatNumber(RECOVERY_CODE_COUNT, locale),
                      })
                    : t("profile.noCodesLeft")}
                </p>
                {admin.twoFactorEnabledAt && (
                  <p>
                    {t("profile.onSince", {
                      date: formatShortDate(admin.twoFactorEnabledAt, locale),
                    })}
                  </p>
                )}
              </>
            ) : (
              <p>{t("profile.twoFactorOff")}</p>
            )}
          </div>
        </div>
        {twoFactorEnabled ? (
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={() => open("newCodes")}>
              {t("profile.newCodes")}
            </Button>
            <Button variant="ghost" size="sm" onClick={() => open("turnOff")}>
              {t("profile.turnOff")}
            </Button>
          </div>
        ) : (
          <Button variant="secondary" size="sm" href={`/${locale}/profile/two-factor`}>
            {t("profile.turnOn")}
          </Button>
        )}
      </div>
      <SessionsList />
      <Modal
        open={dialog?.kind === "newCodes" && dialog.open}
        onClose={close}
        title={t("profile.newCodesTitle")}
      >
        {dialog?.kind === "newCodes" && <NewCodes key={dialog.visit} onClose={close} />}
      </Modal>
      <Modal
        open={dialog?.kind === "turnOff" && dialog.open}
        onClose={close}
        title={t("profile.turnOffTitle")}
      >
        {dialog?.kind === "turnOff" && <TurnOff key={dialog.visit} onClose={close} />}
      </Modal>
    </Card>
  );
}

function NewCodes({ onClose }: { onClose: () => void }) {
  const t = useTranslations("dashboard");
  const refresh = useRefresh();
  const create = useApi().useMutation("post", "/api/v1/admin/auth/2fa/recovery-codes", {
    onSuccess: () => refresh.me(),
  });

  if (create.data) {
    return (
      <div className="grid gap-4">
        <RecoveryCodes codes={create.data.recoveryCodes} />
        <div>
          <Button onClick={onClose}>{t("recoveryCodes.done")}</Button>
        </div>
      </div>
    );
  }
  return (
    <ConfirmWithCode
      text={t("profile.newCodesText")}
      submit={t("profile.create")}
      pending={create.isPending}
      error={create.error}
      onSubmit={(code) => create.mutate({ body: { code } })}
      onCancel={onClose}
    />
  );
}

function TurnOff({ onClose }: { onClose: () => void }) {
  const t = useTranslations("dashboard.profile");
  const toast = useToast();
  const refresh = useRefresh();
  const disable = useApi().useMutation("post", "/api/v1/admin/auth/2fa/disable", {
    onSuccess: () => {
      refresh.me();
      refresh.admins();
      toast("success", t("turnedOff"));
      onClose();
    },
  });

  return (
    <ConfirmWithCode
      text={t("turnOffText")}
      submit={t("turnOff")}
      pending={disable.isPending}
      error={disable.error}
      onSubmit={(code) => disable.mutate({ body: { code } })}
      onCancel={onClose}
    />
  );
}

function ConfirmWithCode({
  text,
  submit: submitLabel,
  pending,
  error,
  onSubmit,
  onCancel,
}: {
  text: ReactNode;
  submit: string;
  pending: boolean;
  error: unknown;
  onSubmit: (code: string) => void;
  onCancel: () => void;
}) {
  const t = useTranslations("dashboard");
  const [code, setCode] = useState("");
  const [incomplete, setIncomplete] = useState(false);

  function submit(event: SubmitEvent) {
    event.preventDefault();
    setIncomplete(code.length < CODE_LENGTH);
    if (code.length === CODE_LENGTH) onSubmit(code);
  }

  return (
    <form noValidate onSubmit={submit} className="grid gap-5">
      <p className="text-ink-muted">{text}</p>
      <FormError error={error} />
      <CodeInput
        label={t("auth.code.label")}
        error={incomplete ? t("auth.code.needed") : undefined}
        value={code}
        onChange={setCode}
      />
      <div className="flex flex-wrap gap-3">
        <Button type="submit" variant="secondary" loading={pending}>
          {submitLabel}
        </Button>
        <Button variant="ghost" onClick={onCancel}>
          {t("common.cancel")}
        </Button>
      </div>
    </form>
  );
}
