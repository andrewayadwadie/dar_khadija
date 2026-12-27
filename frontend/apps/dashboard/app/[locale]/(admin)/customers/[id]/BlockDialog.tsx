"use client";

import { useApi } from "@dar-khadija/api-client";
import { isolate } from "@dar-khadija/i18n";
import { Alert, Button, Modal, TextArea, useLocale } from "@dar-khadija/ui";
import { useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { type SubmitEvent, useId, useRef, useState } from "react";
import { FormError } from "@/components/FormError";
import { useToast } from "@/components/ToastProvider";
import type { OpenDialog } from "@/lib/use-dialog-state";
import { errorCode, useErrorText } from "@/lib/use-error-text";
import {
  CHANGED,
  type Customer,
  CUSTOMER,
  type CustomerDetails,
  DETAILS,
  LISTS,
  NOT_FOUND,
} from "../customers";

const MIN_REASON = 3;
const MAX_REASON = 300;
/** From here on the counter is also read out. */
const NEAR_THE_END = 280;

/** Outline, so that the pink of the main button never stands for harm. */
export const dangerButton = "border-danger! text-danger!";

/** After these the dialog is closed: it asked about something that is no longer so. */
const isOutdated = (error: unknown) => [CHANGED, NOT_FOUND].includes(errorCode(error));

interface DialogProps {
  customer: Customer;
  dialog: OpenDialog;
}

interface Outcome {
  onSuccess: (details: CustomerDetails) => void;
  onError: (error: unknown) => void;
}

/** Changes her account, and shows everywhere what came of it. */
function useChange(id: number, dialog: OpenDialog) {
  const api = useApi();
  const queryClient = useQueryClient();
  const toast = useToast();
  const errorText = useErrorText();
  const isSent = useRef(false);
  const params = { path: { id } };
  const her = [
    api.queryOptions("get", CUSTOMER, { params }).queryKey,
    api.queryOptions("get", DETAILS, { params }).queryKey,
  ] as const;

  /** The badge is also on the lists and on her orders. */
  const readElsewhere = () => {
    for (const queryKey of [[LISTS], ["dashboard-orders"], ["get", "/api/v1/admin/orders/{id}"]])
      void queryClient.invalidateQueries({ queryKey });
  };

  async function saved(details: CustomerDetails, done: string) {
    // An answer that is still on its way is older than this one.
    await Promise.all(her.map((queryKey) => queryClient.cancelQueries({ queryKey })));
    queryClient.setQueryData<CustomerDetails>(her[1], details);
    queryClient.setQueryData<Customer>(
      her[0],
      (seen) => seen && { ...seen, isBlocked: details.block !== null },
    );
    readElsewhere();
    dialog.close();
    toast("success", done);
  }

  function failed(error: unknown) {
    if (!isOutdated(error)) return;
    // She is not as this admin saw her any more: the page shows how she is now.
    for (const queryKey of her) void queryClient.invalidateQueries({ queryKey });
    readElsewhere();
    dialog.close();
    toast("danger", errorText(error));
  }

  /** @param done what the message says after it. */
  return (send: (outcome: Outcome) => void, done: string) => {
    // A second press, also one while the dialog closes, would find her changed and blame a colleague.
    if (isSent.current) return;
    isSent.current = true;
    send({
      onSuccess: (details) => void saved(details, done),
      onError: (error) => {
        isSent.current = false;
        failed(error);
      },
    });
  };
}

/** What a block does, and why it is needed. The reason is only for the Owner and Managers. */
export function BlockDialog({ customer: { id, name }, dialog }: DialogProps) {
  const t = useTranslations("dashboard.customers.block");
  const tCommon = useTranslations("dashboard.common");
  const { num } = useLocale();
  const form = useId();
  const field = useRef<HTMLTextAreaElement>(null);
  const [reason, setReason] = useState("");
  const [wrong, setWrong] = useState<"tooShort" | "tooLong">();
  const api = useApi();
  const params = { path: { id } };
  // An order can have come since she opened the page.
  const now = api.useQuery("get", CUSTOMER, { params }, { staleTime: 0 });
  const block = api.useMutation("post", "/api/v1/admin/customers/{id}/block");
  const change = useChange(id, dialog);
  const openOrders = now.data?.openOrders ?? 0;
  const text = reason.trim();

  function submit(event: SubmitEvent) {
    event.preventDefault();
    const found =
      text.length < MIN_REASON ? "tooShort" : text.length > MAX_REASON ? "tooLong" : undefined;
    setWrong(found);
    if (found) return field.current?.focus();
    change((outcome) => block.mutate({ params, body: { reason: text } }, outcome), t("done"));
  }

  return (
    <Modal
      open={dialog.open}
      onClose={dialog.close}
      title={t("title", { name: isolate(name) })}
      footer={
        <>
          <Button
            form={form}
            type="submit"
            variant="outline"
            className={dangerButton}
            loading={block.isPending}
          >
            {t("button")}
          </Button>
          <Button variant="ghost" onClick={dialog.close}>
            {tCommon("cancel")}
          </Button>
        </>
      }
    >
      <form id={form} noValidate onSubmit={submit} className="grid gap-4 text-body text-ink">
        <ul className="grid list-disc gap-1 ps-5">
          <li>{t("signedOut")}</li>
          <li>{t("kept")}</li>
          <li>{t("notTold")}</li>
        </ul>
        {openOrders > 0 && (
          <Alert tone="warning">
            {t("openOrders", { count: openOrders, shown: num(openOrders) })}
          </Alert>
        )}
        <div className="grid gap-1">
          <TextArea
            ref={field}
            label={t("reason")}
            hint={t("reasonHint")}
            error={wrong && t(wrong)}
            value={reason}
            dir={reason ? "auto" : undefined}
            required
            onChange={({ currentTarget: { value } }) => {
              setReason(value);
              setWrong(undefined);
            }}
          />
          <p
            aria-live={text.length >= NEAR_THE_END ? "polite" : "off"}
            className={`text-body-sm ${text.length > MAX_REASON ? "text-danger" : "text-ink-muted"}`}
          >
            {t("counter", { used: num(text.length) })}
          </p>
        </div>
        <FormError error={isOutdated(block.error) ? undefined : block.error} />
      </form>
    </Modal>
  );
}

export function UnblockDialog({ customer: { id, name }, dialog }: DialogProps) {
  const t = useTranslations("dashboard.customers.unblock");
  const unblock = useApi().useMutation("post", "/api/v1/admin/customers/{id}/unblock");
  const change = useChange(id, dialog);

  return (
    <Modal
      open={dialog.open}
      onClose={dialog.close}
      title={t("title", { name: isolate(name) })}
      footer={
        <>
          <Button
            loading={unblock.isPending}
            onClick={() =>
              change((outcome) => unblock.mutate({ params: { path: { id } } }, outcome), t("done"))
            }
          >
            {t("button")}
          </Button>
          <Button variant="ghost" onClick={dialog.close}>
            {t("back")}
          </Button>
        </>
      }
    >
      <div className="grid gap-4 text-body text-ink">
        <p>{t("text")}</p>
        <FormError error={isOutdated(unblock.error) ? undefined : unblock.error} />
      </div>
    </Modal>
  );
}
