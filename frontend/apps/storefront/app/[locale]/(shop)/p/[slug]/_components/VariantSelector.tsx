"use client";

import type { Locale } from "@dar-khadija/i18n";
import { useReducedMotionSafe } from "@dar-khadija/motion";
import { ColorSwatches, QuantityStepper, SizePicker } from "@dar-khadija/ui";
import { useTranslations } from "next-intl";
import { type ReactNode, useEffect, useId, useRef } from "react";
import { chooseColor, colorAvailable, offeredSizes, sizesFor } from "@/lib/variants";
import { type Missing, useProductSelection } from "./selection";

/**
 * Colour, size and quantity (US1). A sold-out size stays in place, dashed, struck through and named sold out; a
 * sold-out colour keeps its slash. Both can be chosen, to wait for them (016); only a size that the chosen colour is
 * not made in cannot. With one colour and one size there is nothing to choose and both pickers are hidden. Nothing
 * here animates while she chooses.
 */
export function VariantSelector({ locale, sizeGuide }: { locale: Locale; sizeGuide?: ReactNode }) {
  const t = useTranslations("storefront.product.choice");
  const { colors, sizes, rows, selection, select, quantity, setQuantity, maxQuantity, missing } =
    useProductSelection();
  const pickers = colors.length > 1 || sizes.length > 1;
  const offered = offeredSizes(rows, selection.colorId);
  const sellableSizes = sizesFor(rows, selection.colorId);

  return (
    <div className="grid gap-5">
      {pickers && colors.length > 0 && (
        <Asked option="color" missing={missing} message={t("chooseColor")}>
          <ColorSwatches
            label={t("color")}
            soldOutLabel={t("soldOut")}
            value={selection.colorId === null ? "" : String(selection.colorId)}
            onChange={(value) => {
              const id = Number(value);
              select(chooseColor(rows, selection, id, offeredSizes(rows, id)));
            }}
            colors={colors.map(({ id, name, hex }) => ({
              name,
              hex,
              value: String(id),
              soldOut: !colorAvailable(rows, id),
            }))}
          />
        </Asked>
      )}
      {pickers && sizes.length > 0 && (
        <Asked option="size" missing={missing} message={t("chooseSize")}>
          <SizePicker
            action={sizeGuide}
            label={t("size")}
            disabledLabel={t("sizeUnavailable")}
            soldOutLabel={t("soldOut")}
            value={selection.sizeId === null ? "" : String(selection.sizeId)}
            onChange={(value) => select({ ...selection, sizeId: Number(value) })}
            sizes={sizes.map(({ id, code }) => ({
              label: code,
              value: String(id),
              disabled: !offered.has(id),
              soldOut: !sellableSizes.has(id),
            }))}
          />
        </Asked>
      )}
      {sizeGuide && (!pickers || sizes.length === 0) && <div>{sizeGuide}</div>}
      {/* Its own width: a grid item would stretch the pill across the column. */}
      <div>
        <QuantityStepper
          label={t("quantity")}
          locale={locale}
          value={quantity}
          max={maxQuantity}
          onChange={setQuantity}
        />
      </div>
    </div>
  );
}

/** A picker that Add asked for: scrolled to, outlined in the danger colour, with the reason, and focused. */
function Asked({
  option,
  missing,
  message,
  children,
}: {
  option: Missing;
  missing: { option: Missing; ask: number } | null;
  message: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const id = useId();
  const asked = missing?.option === option;
  const ask = asked ? missing.ask : 0;

  const reduced = useReducedMotionSafe();
  useEffect(() => {
    if (!ask) return;
    // Centred, so neither the sticky header nor the phone's sticky add bar covers it.
    ref.current?.scrollIntoView?.({ block: "center", behavior: reduced ? "auto" : "smooth" });
    // The first that can be sold; where nothing can, she chooses what to wait for.
    const first = (which: string) =>
      ref.current?.querySelector<HTMLInputElement>(`input:not(:disabled)${which}`);
    (first(":not([data-sold-out])") ?? first(""))?.focus({ preventScroll: true });
  }, [ask, reduced]);

  return (
    <div
      ref={ref}
      data-asked={asked || undefined}
      aria-describedby={asked ? id : undefined}
      className={
        asked ? "-m-2 grid gap-2 rounded-md p-2 ring-2 ring-danger" : "grid gap-2 rounded-md"
      }
    >
      {children}
      {asked && (
        <p id={id} role="alert" className="text-body-sm text-danger">
          {message}
        </p>
      )}
    </div>
  );
}
