"use client";

import { useApi } from "@dar-khadija/api-client";
import { Button, Modal, Select, TextArea } from "@dar-khadija/ui";
import { useTranslations } from "next-intl";
import { useId, useState } from "react";
import type { OpenDialog } from "@/lib/use-dialog-state";
import {
  MAX_NOTE,
  type NextStatus,
  type Order,
  orderRequest,
  type StaffReason,
  staffReasons,
  type WriteResult,
} from "./order";
import { staleOrder, WriteError } from "./WriteError";

export function StatusDialog({
  order,
  status,
  dialog,
  saved,
  reload,
}: { order: Order; status: NextStatus; dialog: OpenDialog } & WriteResult) {
  const t = useTranslations("dashboard.orders");
  const id = useId();
  const [note, setNote] = useState("");
  const [reason, setReason] = useState<StaffReason>();
  const cancel = status === "Cancelled";
  const title = t(`actions.${status}`);
  const change = useApi().useMutation("patch", "/api/v1/admin/orders/{id}/status");

  return (
    <Modal
      open={dialog.open}
      onClose={change.isPending ? () => {} : dialog.close}
      title={title}
      footer={
        <>
          <Button
            form={id}
            type="submit"
            loading={change.isPending}
            disabled={(cancel && !reason) || staleOrder(change.error)}
          >
            {title}
          </Button>
          <Button variant="outline" onClick={dialog.close} disabled={change.isPending}>
            {t("close")}
          </Button>
        </>
      }
    >
      <form
        id={id}
        className="grid gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          if (change.isPending || staleOrder(change.error) || (cancel && !reason)) return;
          change.mutate(
            {
              ...orderRequest(order.id),
              body: {
                status,
                cancelReason: cancel ? reason : undefined,
                note: note.trim() || null,
                version: order.version,
              },
            },
            { onSuccess: saved },
          );
        }}
      >
        {cancel && (
          <Select
            required
            label={t("cancelReason")}
            value={reason ?? ""}
            onChange={({ currentTarget: { value } }) =>
              setReason(staffReasons.find((one) => one === value))
            }
            options={[
              { value: "", label: t("chooseReason") },
              ...staffReasons.map((value) => ({ value, label: t(`reasons.${value}`) })),
            ]}
          />
        )}
        <TextArea
          label={t("note")}
          hint={t("notePrivate")}
          value={note}
          maxLength={MAX_NOTE}
          onChange={({ currentTarget: { value } }) => setNote(value)}
        />
        <WriteError error={change.error} reload={reload} />
      </form>
    </Modal>
  );
}
