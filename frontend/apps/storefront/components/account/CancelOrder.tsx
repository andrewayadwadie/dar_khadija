"use client";

import { type components, useApi } from "@dar-khadija/api-client";
import type { Locale } from "@dar-khadija/i18n";
import { Alert, Button, Modal, Select } from "@dar-khadija/ui";
import { useTranslations } from "next-intl";
import { useRef, useState } from "react";
import { inLanguage } from "@/lib/auth/useAddresses";
import type { Order } from "@/lib/orders/useOrders";
import { isRefusal, useRefusalText } from "../login/useRefusalText";

type Reason = components["schemas"]["CancelReason"];

/** Hers. The staff have a list of their own. */
const reasons = [
  "ChangedMind",
  "WrongItems",
  "WrongAddress",
  "TakesTooLong",
  "CustomerOther",
] as const satisfies readonly Reason[];

/** Asks once more, with the reason. Only for an order that nobody at the shop has confirmed yet. */
export function CancelOrder({
  locale,
  number,
  onCancelled,
  onTooLate,
}: {
  locale: Locale;
  number: string;
  /** Gets the order as it is now. */
  onCancelled: (order: Order) => void;
  /** The shop confirmed it a moment ago, or she cancelled it on another device. */
  onTooLate: () => Promise<void>;
}) {
  const t = useTranslations("storefront.account.orders.cancel");
  const refusalText = useRefusalText(locale);
  const cancel = useApi().useMutation("post", "/api/v1/me/orders/{number}/cancel");
  const [isOpen, setOpen] = useState(false);
  const [reason, setReason] = useState<Reason>();
  const [isMissing, setMissing] = useState(false);
  const select = useRef<HTMLSelectElement>(null);

  function open() {
    cancel.reset();
    setReason(undefined);
    setMissing(false);
    setOpen(true);
  }

  function confirm() {
    if (!reason) {
      setMissing(true);
      select.current?.focus();
      return;
    }
    cancel.mutate(
      { params: { path: { number }, ...inLanguage(locale) }, body: { reason } },
      {
        onSuccess: onCancelled,
        onError: (refusal) => {
          if (isRefusal(refusal, "ORDER_NOT_CANCELLABLE")) void onTooLate();
        },
      },
    );
  }

  return (
    <>
      <Button variant="outline" className="justify-self-start" onClick={open}>
        {t("start")}
      </Button>
      <Modal
        open={isOpen}
        onClose={() => setOpen(false)}
        title={t("title")}
        footer={
          <>
            <Button variant="secondary" loading={cancel.isPending} onClick={confirm}>
              {t("confirm")}
            </Button>
            <Button variant="ghost" onClick={() => setOpen(false)}>
              {t("keep")}
            </Button>
          </>
        }
      >
        <div className="grid gap-4">
          {cancel.error && !isRefusal(cancel.error, "ORDER_NOT_CANCELLABLE") && (
            <Alert tone="danger">
              {isRefusal(cancel.error, "RATE_LIMITED") ? refusalText(cancel.error) : t("failed")}
            </Alert>
          )}
          <p className="text-body text-ink">{t("lead")}</p>
          <Select
            ref={select}
            label={t("reason")}
            placeholder={t("choose")}
            options={reasons.map((value) => ({ value, label: t(`reasons.${value}`) }))}
            value={reason ?? ""}
            error={isMissing ? t("choose") : undefined}
            onChange={(event) => {
              setReason(event.target.value as Reason);
              setMissing(false);
            }}
          />
        </div>
      </Modal>
    </>
  );
}
