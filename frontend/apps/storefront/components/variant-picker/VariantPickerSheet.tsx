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
  const [color, setColor] = useState<number | null>(null);
  const [size, setSize] = useState<number | null>(null);
  const { options, variants } = availability;
  const sellable = variants.filter((variant) => variant.inStock);
  const choice = sellable.find((variant) => variant.colorId === color && variant.sizeId === size);

  function chooseColor(value: string) {
    const next = Number(value);
    setColor(next);
    if (!sellable.some((variant) => variant.colorId === next && variant.sizeId === size))
      setSize(null);
  }

  return (
    <>
      {children}
      {options.colors.length > 0 && (
        <ColorSwatches
          label={t("color")}
          value={color === null ? "" : String(color)}
          onChange={chooseColor}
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
          value={size === null ? "" : String(size)}
          onChange={(value) => setSize(Number(value))}
          sizes={options.sizes.map(({ id, code, available }) => ({
            label: code,
            value: String(id),
            disabled:
              !available ||
              (color !== null &&
                !sellable.some((variant) => variant.colorId === color && variant.sizeId === id)),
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
