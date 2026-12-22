"use client";

import { type components, createApi } from "@dar-khadija/api-client";
import { type Locale } from "@dar-khadija/i18n";
import {
  Button,
  ColorSwatches,
  Drawer,
  IconButton,
  Popover,
  Price,
  SizePicker,
  useLocale,
  useTouchControls,
} from "@dar-khadija/ui";
import { queryOptions, useQuery } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { type ReactNode, type RefObject, useState } from "react";
import {
  chooseColor,
  fromAvailability,
  type Selection,
  sellable,
  sizesFor,
  variantFor,
} from "@/lib/variants";

export function variantAvailability(productId: number, locale: Locale) {
  return queryOptions({
    queryKey: ["variant-availability", productId, locale] as const,
    queryFn: async ({ signal }) => {
      const { data } = await createApi(window.location.origin).GET(
        "/api/v1/products/{id}/variants/availability",
        {
          params: { path: { id: productId }, query: { lang: locale } },
          cache: "no-store",
          signal,
        },
      );
      if (!data) throw new Error("No variant availability");
      return data;
    },
  });
}

interface PickerProps {
  anchor: RefObject<HTMLElement | null>;
  open: boolean;
  productId: number;
  locale: Locale;
  price: number;
  compareAt?: number;
  busy?: boolean;
  onClose: () => void;
  onAdd: (variantId: number) => void;
  feedback?: ReactNode;
}

export function VariantPickerSheet({ anchor, open, onClose, feedback, ...props }: PickerProps) {
  const t = useTranslations("storefront.quickAdd");
  const { t: ui } = useLocale(props.locale);
  const touch = useTouchControls();
  const title = t("title");
  const contents = open && (
    <div className="grid w-full max-w-drawer gap-4 p-5 sm:min-w-80">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-title text-ink-heading">{title}</h2>
        <IconButton icon="close" variant="quiet" size="sm" label={ui("close")} onClick={onClose} />
      </div>
      <PickerContents {...props} />
      {feedback}
    </div>
  );
  return touch ? (
    <Drawer
      side="bottom"
      className="pointer-events-auto"
      label={title}
      open={open}
      onClose={onClose}
    >
      {contents}
    </Drawer>
  ) : (
    <Popover anchor={anchor} label={title} open={open} onClose={onClose} locale={props.locale}>
      {contents}
    </Popover>
  );
}

function PickerContents({
  productId,
  locale,
  price,
  compareAt,
  busy,
  onAdd,
}: Omit<PickerProps, "anchor" | "open" | "onClose" | "feedback">) {
  const t = useTranslations("storefront.quickAdd");
  const query = useQuery(variantAvailability(productId, locale));
  if (!query.data) {
    return query.isError ? (
      <div className="grid justify-items-start gap-3">
        <p role="alert" className="text-body-sm text-danger">
          {t("loadError")}
        </p>
        <Button variant="outline" size="sm" onClick={() => void query.refetch()}>
          {t("retry")}
        </Button>
      </div>
    ) : (
      <p role="status">{t("loading")}</p>
    );
  }
  return (
    <VariantChoices availability={query.data} locale={locale} busy={busy} onAdd={onAdd}>
      <Price amount={price} compareAt={compareAt} locale={locale} />
    </VariantChoices>
  );
}

function VariantChoices({
  availability,
  locale,
  busy,
  onAdd,
  children,
}: {
  availability: components["schemas"]["VariantAvailabilityView"];
  locale: Locale;
  busy?: boolean;
  onAdd: (id: number) => void;
  children: ReactNode;
}) {
  const t = useTranslations("storefront.quickAdd");
  const { num } = useLocale(locale);
  const [selection, setSelection] = useState<Selection>({ colorId: null, sizeId: null });
  const { options } = availability;
  const rows = availability.variants.map(fromAvailability);
  const shape = { colors: options.colors.length, sizes: options.sizes.length };
  const found = variantFor(rows, selection, shape);
  const choice = found && sellable(found) ? found : undefined;
  const sizes = sizesFor(rows, selection.colorId);

  return (
    <>
      {children}
      {options.colors.length > 0 && (
        <ColorSwatches
          label={t("color")}
          disabledLabel={t("soldOut")}
          value={selection.colorId === null ? "" : String(selection.colorId)}
          onChange={(value) => setSelection(chooseColor(rows, selection, Number(value)))}
          colors={options.colors.map(({ id, name, hex, available }) => ({
            name,
            hex,
            value: String(id),
            disabled: !available,
          }))}
        />
      )}
      {options.sizes.length > 0 && (
        <SizePicker
          label={t("size")}
          disabledLabel={t("soldOut")}
          value={selection.sizeId === null ? "" : String(selection.sizeId)}
          onChange={(value) => setSelection({ ...selection, sizeId: Number(value) })}
          sizes={options.sizes.map(({ id, code, available }) => ({
            label: code,
            value: String(id),
            disabled: !available || !sizes.has(id),
          }))}
        />
      )}
      {choice?.lowStockCount != null && (
        <p className="text-body-sm text-warning">
          {t("lowStock", { count: num(choice.lowStockCount) })}
        </p>
      )}
      <Button
        block
        disabled={!choice}
        loading={busy}
        onClick={() => choice && onAdd(choice.id)}
        iconStart="bag"
      >
        {t("add")}
      </Button>
    </>
  );
}
