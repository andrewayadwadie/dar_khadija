"use client";

import { useApi } from "@dar-khadija/api-client";
import { Button, Checkbox, Icon, Modal } from "@dar-khadija/ui";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { FormError } from "@/components/FormError";
import { useToast } from "@/components/ToastProvider";
import type { OpenDialog } from "@/lib/use-dialog-state";
import { useRefresh } from "@/lib/use-refresh";
import type { Admin } from "./admin";

export function TurnOffTwoFactor({ admin, dialog }: { admin: Admin; dialog: OpenDialog }) {
  const t = useTranslations("dashboard.admins.disable");
  return (
    <Modal
      open={dialog.open}
      onClose={dialog.close}
      title={t("title", { name: admin.fullName })}
      icon={
        <span className="grid size-13 place-items-center rounded-full bg-warning-soft text-warning">
          <Icon name="alert" size={22} />
        </span>
      }
    >
      <Question admin={admin} onClose={dialog.close} />
    </Modal>
  );
}

function Question({ admin, onClose }: { admin: Admin; onClose: () => void }) {
  const t = useTranslations("dashboard.admins.disable");
  const common = useTranslations("dashboard.common");
  const name = admin.fullName;
  const toast = useToast();
  const refresh = useRefresh();
  const [sure, setSure] = useState(false);
  const turnOff = useApi().useMutation("delete", "/api/v1/admin/users/{id}/2fa", {
    onSuccess: () => {
      refresh.admins();
      toast("success", t("done", { name }));
      onClose();
    },
  });

  return (
    <div className="grid gap-5">
      <p className="text-ink-muted">{t("lead")}</p>
      <FormError error={turnOff.error} />
      <Checkbox
        label={t("confirm", { name })}
        checked={sure}
        onChange={(event) => setSure(event.target.checked)}
      />
      <div className="flex flex-wrap justify-end gap-3">
        <Button variant="ghost" onClick={onClose}>
          {common("cancel")}
        </Button>
        <Button
          variant="secondary"
          disabled={!sure}
          loading={turnOff.isPending}
          onClick={() => turnOff.mutate({ params: { path: { id: admin.id } } })}
        >
          {t("submit")}
        </Button>
      </div>
    </div>
  );
}
