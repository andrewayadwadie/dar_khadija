"use client";

import { type components, useApi } from "@dar-khadija/api-client";
import { Button, Modal, Select, TextArea, TextField, useLocale } from "@dar-khadija/ui";
import { useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { type SubmitEvent, useState } from "react";
import { Choices } from "@/components/Choices";
import { FormError } from "@/components/FormError";
import { useToast } from "@/components/ToastProvider";

export type StockReason = components["schemas"]["StockReason"];
export type StockAdjusted = components["schemas"]["StockAdjusted"];

/** The reasons an admin may give; Order and OrderCancel are written by orders (011). */
export const adminReasons = ["Restock", "Damage", "Correction", "Return"] as const;
/** As in StockMovement.MaxNoteLength. */
export const MAX_NOTE = 300;
/** More than a shop ever receives at once; it keeps a slip of the finger out of the ledger. */
export const MAX_CHANGE = 100_000;

const FORM = "stock-adjust";
type Direction = "add" | "remove";

/** What the dialog shows about the variant being changed. */
export interface AdjustTarget {
  variantId: number;
  /** Colour · size, in her language. */
  label: string;
  sku: string | null;
  stockQuantity: number;
}

/**
 * Adds to or takes from one variant's stock with a reason and a note (FR-009). It shows the stock before,
 * the change and the stock after, and refuses a change below zero before asking the API, which checks it
 * again under a row lock.
 */
export function StockAdjustDialog({
  open,
  onClose,
  target,
  onAdjusted,
}: {
  open: boolean;
  onClose: () => void;
  target: AdjustTarget | undefined;
  onAdjusted?: (adjusted: StockAdjusted) => void;
}) {
  const t = useTranslations("dashboard.catalog.stock");
  const common = useTranslations("dashboard.common");
  const { num } = useLocale();
  const toast = useToast();
  const queryClient = useQueryClient();
  const adjust = useApi().useMutation("post", "/api/v1/admin/variants/{id}/stock-adjust");

  const [direction, setDirection] = useState<Direction>("add");
  const [quantity, setQuantity] = useState("");
  const [chosenReason, setReason] = useState<StockReason>();
  const [note, setNote] = useState("");
  const [tried, setTried] = useState(false);
  const [failure, setFailure] = useState<unknown>();

  // Until she picks one, the reason follows the direction.
  const reason = chosenReason ?? (direction === "add" ? "Restock" : "Damage");
  const amount = /^\d+$/.test(quantity.trim()) ? Number(quantity.trim()) : NaN;
  const valid = Number.isInteger(amount) && amount > 0 && amount <= MAX_CHANGE;
  const change = valid ? (direction === "add" ? amount : -amount) : 0;
  const current = target?.stockQuantity ?? 0;
  const after = current + change;
  const quantityError = !tried
    ? undefined
    : !valid
      ? t("adjust.quantityInvalid", { max: num(MAX_CHANGE) })
      : after < 0
        ? t("adjust.belowZero", { count: num(current) })
        : undefined;

  function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    setTried(true);
    setFailure(undefined);
    if (!target || !valid || after < 0) return;
    adjust.mutate(
      {
        params: { path: { id: target.variantId } },
        body: { change, reason, note: note.trim() || null },
      },
      {
        onSuccess: (adjusted) => {
          toast(
            "success",
            t("adjust.done", { label: target.label, count: num(adjusted.stockQuantity) }),
          );
          // The product, its list, the low-stock list and the history all show this stock.
          void queryClient.invalidateQueries({
            predicate: ({ queryKey }) =>
              typeof queryKey[1] === "string" &&
              /^\/api\/v1\/admin\/(products|variants|stock)/.test(queryKey[1]),
          });
          onAdjusted?.(adjusted);
          onClose();
        },
        onError: setFailure,
      },
    );
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t("adjust.title")}
      footer={
        <>
          <Button type="submit" form={FORM} loading={adjust.isPending}>
            {t("adjust.save")}
          </Button>
          <Button variant="outline" onClick={onClose}>
            {common("cancel")}
          </Button>
        </>
      }
    >
      <form id={FORM} onSubmit={submit} className="grid gap-5" noValidate>
        {target && (
          <p className="flex flex-wrap items-baseline gap-x-3 text-label text-ink">
            <span className="font-semibold">{target.label}</span>
            {target.sku && (
              <span dir="ltr" className="font-mono text-caption text-ink-muted">
                {target.sku}
              </span>
            )}
          </p>
        )}
        <FormError error={failure} />
        <Choices<Direction>
          label={t("adjust.direction")}
          hideLabel
          look="bar"
          value={direction}
          onChange={setDirection}
          options={[
            { value: "add", label: t("adjust.add") },
            { value: "remove", label: t("adjust.remove") },
          ]}
        />
        <TextField
          name="quantity"
          label={t("adjust.quantity")}
          inputMode="numeric"
          autoComplete="off"
          value={quantity}
          onChange={(event) => setQuantity(event.currentTarget.value)}
          hint={direction === "remove" ? t("adjust.belowZeroHint") : undefined}
          error={quantityError}
        />
        <Select
          name="reason"
          label={t("adjust.reason")}
          value={reason}
          onChange={(event) => setReason(event.currentTarget.value as StockReason)}
          options={adminReasons.map((each) => ({ value: each, label: t(`reasons.${each}`) }))}
        />
        <TextArea
          name="note"
          label={t("adjust.note")}
          rows={3}
          maxLength={MAX_NOTE}
          value={note}
          onChange={(event) => setNote(event.currentTarget.value)}
        />
        <dl
          aria-live="polite"
          className="grid grid-cols-3 gap-2 rounded-lg bg-surface-sunken p-4 text-center"
        >
          <Figure label={t("adjust.current")} value={num(current)} />
          <Figure
            label={t("adjust.change")}
            value={change > 0 ? `+${num(change)}` : change < 0 ? `−${num(-change)}` : num(0)}
            tone={change > 0 ? "text-success" : change < 0 ? "text-danger" : undefined}
          />
          <Figure
            label={t("adjust.after")}
            value={num(after)}
            tone={after < 0 ? "text-danger" : "text-ink-heading"}
          />
        </dl>
      </form>
    </Modal>
  );
}

function Figure({ label, value, tone }: { label: string; value: string; tone?: string }) {
  return (
    <div className="grid gap-1">
      <dt className="text-caption text-ink-muted">{label}</dt>
      <dd dir="ltr" className={`font-display text-heading-3 tabular-nums ${tone ?? "text-ink"}`}>
        {value}
      </dd>
    </div>
  );
}
