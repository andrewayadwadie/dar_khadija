"use client";

import { useApi } from "@dar-khadija/api-client";
import { Button, Checkbox, Modal, Price, TextArea, useLocale } from "@dar-khadija/ui";
import { useTranslations } from "next-intl";
import { useId, useState } from "react";
import type { OpenDialog } from "@/lib/use-dialog-state";
import { MAX_NOTE, type Order, orderRequest, type WriteResult } from "./order";
import { staleOrder, WriteError } from "./WriteError";

export function ReturnDialog({
  order,
  dialog,
  saved,
  reload,
}: { order: Order; dialog: OpenDialog } & WriteResult) {
  const t = useTranslations("dashboard.orders");
  const { lang, num } = useLocale();
  const form = useId();
  const [selected, setSelected] = useState<Map<number, boolean>>(() => new Map());
  const [note, setNote] = useState("");
  const returns = useApi().useMutation("post", "/api/v1/admin/orders/{id}/returns");
  const available = order.items.filter(({ returnedAt }) => !returnedAt);
  /** In piasters. What she pays for a line is its price without its share of the discount. */
  const returning = available
    .filter(({ id }) => selected.has(id))
    .reduce((sum, item) => sum + Math.round((item.lineTotal - item.discount) * 100), 0);
  const remaining =
    available.length === selected.size
      ? 0
      : (Math.round(order.amountToCollect * 100) - returning) / 100;

  function toggle(id: number, checked: boolean) {
    const next = new Map(selected);
    if (checked) next.set(id, false);
    else next.delete(id);
    setSelected(next);
  }

  return (
    <Modal
      open={dialog.open}
      onClose={returns.isPending ? () => {} : dialog.close}
      title={t("returnLines")}
      footer={
        <>
          <Button
            form={form}
            type="submit"
            loading={returns.isPending}
            disabled={!selected.size || staleOrder(returns.error)}
          >
            {t("confirmReturn")}
          </Button>
          <Button variant="outline" onClick={dialog.close} disabled={returns.isPending}>
            {t("close")}
          </Button>
        </>
      }
    >
      <form
        id={form}
        className="grid gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          if (!selected.size || returns.isPending || staleOrder(returns.error)) return;
          returns.mutate(
            {
              ...orderRequest(order.id),
              body: {
                lines: Array.from(selected, ([itemId, restock]) => ({ itemId, restock })),
                note: note.trim() || null,
                version: order.version,
              },
            },
            { onSuccess: saved },
          );
        }}
      >
        <fieldset className="grid gap-3">
          <legend className="mb-3 text-body-sm text-ink-muted">{t("selectReturns")}</legend>
          {available.map((item) => (
            <div className="grid gap-2 rounded-lg border border-line p-3" key={item.id}>
              <Checkbox
                checked={selected.has(item.id)}
                label={
                  <>
                    <bdi>{lang === "ar" ? item.productNameAr : item.productNameEn}</bdi> ×{" "}
                    {num(item.quantity)} · <bdi dir="ltr">{item.sku}</bdi>
                  </>
                }
                onChange={(event) => toggle(item.id, event.currentTarget.checked)}
              />
              {selected.has(item.id) && (
                <Checkbox
                  className="ms-7"
                  checked={selected.get(item.id)}
                  label={t("restock")}
                  onChange={(event) =>
                    setSelected(new Map(selected).set(item.id, event.currentTarget.checked))
                  }
                />
              )}
            </div>
          ))}
        </fieldset>
        <div
          aria-live="polite"
          className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-surface-sunken p-4"
        >
          <span>{t("newAmount")}</span>
          <Price amount={remaining} />
        </div>
        <TextArea
          label={t("note")}
          hint={t("notePrivate")}
          value={note}
          maxLength={MAX_NOTE}
          onChange={({ currentTarget: { value } }) => setNote(value)}
        />
        <WriteError error={returns.error} reload={reload} />
      </form>
    </Modal>
  );
}
