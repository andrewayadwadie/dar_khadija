"use client";

import { type components, useApi } from "@dar-khadija/api-client";
import type { Messages } from "@dar-khadija/i18n";
import { Alert, Button, Modal, Select, useLocale } from "@dar-khadija/ui";
import { useQueryClient } from "@tanstack/react-query";
import { Eye, FolderInput, Trophy, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { type ButtonHTMLAttributes, type ReactNode, type SubmitEvent, useState } from "react";
import { useToast } from "@/components/ToastProvider";
import { useErrorText } from "@/lib/use-error-text";
import type { CategoryChoice } from "./products";

type Body = components["schemas"]["BulkProductsBody"];
type Result = components["schemas"]["BulkProductsResult"];
/** One bulk change, before the products are named. */
export type BulkAction = Omit<Body, "ids">;
type Missing = keyof Messages["dashboard"]["catalog"]["products"]["missing"];

/** What a bulk change did, with the names the products had when it was made. */
export interface Outcome extends Result {
  names: ReadonlyMap<number, string>;
}

/** Sends one bulk change and brings the list up to date, also when some products were skipped. */
export function useBulk(onDone: (outcome: Outcome) => void) {
  const queryClient = useQueryClient();
  const toast = useToast();
  const errorText = useErrorText();
  const bulk = useApi().useMutation("post", "/api/v1/admin/products/bulk");

  return {
    pending: bulk.isPending,
    async send(body: Body, names: ReadonlyMap<number, string>) {
      try {
        const result = await bulk.mutateAsync({ body });
        onDone({ ...result, names });
      } catch (error) {
        toast("danger", errorText(error));
      } finally {
        void queryClient.invalidateQueries({ queryKey: ["get", "/api/v1/admin/products"] });
      }
    },
  };
}

export function BulkBar({
  count,
  total,
  onSelectMatching,
  onClear,
  onAction,
  onMove,
  pending,
}: {
  count: number;
  /** How many match the filters, when all of them can be selected; otherwise undefined. */
  total: number | undefined;
  onSelectMatching: () => void;
  onClear: () => void;
  onAction: (action: BulkAction) => void;
  onMove: () => void;
  pending: boolean;
}) {
  const t = useTranslations("dashboard.catalog.products");
  const { num } = useLocale();

  return (
    <section
      aria-label={t("bulk.label")}
      className="sticky bottom-4 z-10 flex flex-wrap items-center gap-x-4 gap-y-3 rounded-lg bg-secondary px-5 py-3 text-on-secondary shadow-md"
    >
      <p role="status" className="text-label font-semibold">
        {t("selected", { count, shown: num(count) })}
      </p>
      {total !== undefined && count < total && (
        <button
          type="button"
          onClick={onSelectMatching}
          className="text-body-sm underline underline-offset-4 hover:no-underline"
        >
          {t("selectMatching", { total: num(total) })}
        </button>
      )}
      <div className="flex flex-wrap gap-2 md:ms-auto">
        <BarButton
          icon={<Eye size={16} />}
          disabled={pending}
          onClick={() => onAction({ action: "Activate" })}
        >
          {t("bulk.activate")}
        </BarButton>
        <BarButton
          icon={<X size={16} />}
          disabled={pending}
          onClick={() => onAction({ action: "Deactivate" })}
        >
          {t("bulk.deactivate")}
        </BarButton>
        <BarButton icon={<FolderInput size={16} />} disabled={pending} onClick={onMove}>
          {t("bulk.move")}
        </BarButton>
        <BarButton
          icon={<Trophy size={16} />}
          disabled={pending}
          onClick={() => onAction({ action: "BestSeller", isBestSeller: true })}
        >
          {t("bulk.addBestSeller")}
        </BarButton>
        <BarButton
          icon={<Trophy size={16} />}
          disabled={pending}
          onClick={() => onAction({ action: "BestSeller", isBestSeller: false })}
        >
          {t("bulk.removeBestSeller")}
        </BarButton>
        <button
          type="button"
          aria-label={t("bulk.clear")}
          title={t("bulk.clear")}
          onClick={onClear}
          className="grid size-9 place-items-center rounded-full bg-on-secondary/15 hover:bg-on-secondary/25 focus-visible:outline-2 focus-visible:outline-on-secondary"
        >
          <X size={18} aria-hidden />
        </button>
      </div>
    </section>
  );
}

function BarButton({
  icon,
  children,
  ...rest
}: { icon: ReactNode; children: string } & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      {...rest}
      className="inline-flex h-9 items-center gap-1.5 rounded-pill border border-on-secondary/40 px-4 text-body-sm hover:bg-on-secondary/10 focus-visible:outline-2 focus-visible:outline-on-secondary disabled:opacity-60 [&_svg]:flex-none"
    >
      <span aria-hidden className="contents">
        {icon}
      </span>
      {children}
    </button>
  );
}

const FORM = "move-products";

export function MoveDialog({
  open,
  onClose,
  categories,
  onMove,
  pending,
}: {
  open: boolean;
  onClose: () => void;
  categories: CategoryChoice[] | undefined;
  onMove: (categoryId: number) => void;
  pending: boolean;
}) {
  const t = useTranslations("dashboard.catalog.products.move");
  const common = useTranslations("dashboard.common");
  const [missing, setMissing] = useState(false);

  function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const id = Number(new FormData(event.currentTarget).get("categoryId"));
    setMissing(!id);
    if (id) onMove(id);
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t("title")}
      footer={
        <>
          <Button type="submit" form={FORM} variant="secondary" loading={pending}>
            {t("confirm")}
          </Button>
          <Button variant="ghost" onClick={onClose}>
            {common("cancel")}
          </Button>
        </>
      }
    >
      <form id={FORM} onSubmit={submit} className="grid gap-4" noValidate>
        <p className="text-body text-ink-muted">{t("text")}</p>
        <Select
          name="categoryId"
          label={t("to")}
          defaultValue=""
          error={missing ? t("choose") : undefined}
          options={[
            { value: "", label: t("choose") },
            ...(categories ?? []).map(({ id, label }) => ({ value: String(id), label })),
          ]}
        />
      </form>
    </Modal>
  );
}

/** What happened, and for each skipped product why, until she closes it. */
export function BulkResult({ outcome, onClose }: { outcome: Outcome; onClose: () => void }) {
  const t = useTranslations("dashboard.catalog.products");
  const { num, lang } = useLocale();
  const list = (items: string[]) => items.join(lang === "ar" ? "، " : ", ");
  const { updated, skipped, names } = outcome;

  function reason({ code, missing }: (typeof skipped)[number]) {
    if (code === "PRODUCT_NOT_FOUND") return t("result.notFound");
    if (missing.length > 0) {
      const items = missing.map((item) =>
        t.has(`missing.${item as Missing}`) ? t(`missing.${item as Missing}`) : item,
      );
      return t("result.missing", { items: list(items) });
    }
    return t("result.other");
  }

  return (
    <Alert
      tone={skipped.length > 0 ? "warning" : "success"}
      title={t("result.updated", { count: updated.length, shown: num(updated.length) })}
      onClose={onClose}
    >
      {skipped.length > 0 && (
        <div className="grid gap-1">
          <p>{t("result.skipped", { count: skipped.length, shown: num(skipped.length) })}</p>
          <ul className="grid list-disc gap-1 ps-5">
            {skipped.map((skip) => (
              <li key={skip.id}>
                <span className="font-semibold">{names.get(skip.id) ?? `#${num(skip.id)}`}</span>
                {": "}
                {reason(skip)}
              </li>
            ))}
          </ul>
        </div>
      )}
    </Alert>
  );
}
