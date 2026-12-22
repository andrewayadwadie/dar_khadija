"use client";

import type { Locale } from "@dar-khadija/i18n";
import { useReducedMotionSafe } from "@dar-khadija/motion";
import { Button, IconButton, Toast, useTouchControls } from "@dar-khadija/ui";
import { useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useCallback, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useAddToCart } from "@/lib/shop/ShopProvider";
import type { AddOutcome } from "@/lib/shop/shopStore";
import { type Flight, FlyToBag, flightFrom } from "../FlyToBag";
import { variantAvailability, VariantPickerSheet } from "../variant-picker/VariantPickerSheet";

export interface QuickAddProps {
  id: number;
  locale: Locale;
  price: number;
  compareAt?: number;
  href: string;
  inStock: boolean;
  hasVariants: boolean;
  defaultVariantId: number | null;
  /** A labelled button also stays labelled on touch screens. */
  label?: string;
  disabled?: boolean;
  onAdded?: () => void;
}

type Message = "soldOutNow" | "limitReached" | "loadError" | "bagFull" | "noCookies";

/** The outcomes that explain themselves. The others depend on what is in stock now. */
const messages: Partial<Record<AddOutcome, Message>> = {
  failed: "loadError",
  lineFull: "limitReached",
  full: "bagFull",
  noCookies: "noCookies",
};

export function QuickAdd({
  id,
  locale,
  price,
  compareAt,
  href,
  inStock,
  hasVariants,
  defaultVariantId,
  label,
  disabled,
  onAdded,
}: QuickAddProps) {
  const t = useTranslations("storefront.quickAdd");
  const touch = useTouchControls();
  const reduced = useReducedMotionSafe();
  const queryClient = useQueryClient();
  const add = useAddToCart();
  const anchor = useRef<HTMLDivElement>(null);
  const pending = useRef(false);
  const [busy, setBusy] = useState(false);
  const [picker, setPicker] = useState<"unopened" | "open" | "closed">("unopened");
  const [message, setMessage] = useState<Message | null>(null);
  const [flight, setFlight] = useState<Flight | null>(null);
  const open = picker === "open";
  const finishFlight = useCallback(() => setFlight(null), []);

  async function addChecked(variantId: number) {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setMessage(null);
    try {
      const thumbnail =
        !reduced && anchor.current
          ? flightFrom(
              anchor.current
                .closest("article")
                ?.querySelector<HTMLImageElement>("[data-card-cover]"),
            )
          : null;
      const outcome = await add({ productId: id, variantId, quantity: 1 });
      if (outcome === "added") {
        setFlight(thumbnail);
        if (open) setPicker("closed");
        onAdded?.();
      } else if (messages[outcome]) {
        setMessage(messages[outcome]);
      } else {
        // Refused: sold out since the sheet opened, or the line already holds the most allowed.
        const current = await queryClient
          .fetchQuery({ ...variantAvailability(id, locale), staleTime: 0, retry: false })
          .catch(() => null);
        const still = current?.variants.some((v) => v.id === variantId && v.inStock);
        setMessage(outcome === "refused" && still ? "limitReached" : "soldOutNow");
      }
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  function trigger() {
    if (pending.current || disabled) return;
    if (hasVariants) setPicker(open ? "closed" : "open");
    else if (defaultVariantId !== null) void addChecked(defaultVariantId);
  }

  if (!inStock)
    return (
      <Button
        className="pointer-events-auto"
        variant="secondary"
        size="sm"
        href={href}
        prefetch={false}
      >
        {t("notify")}
      </Button>
    );
  const toast = (
    <Toast tone="danger" open={message !== null} onClose={() => setMessage(null)}>
      {message && t(message)}
    </Toast>
  );
  const dialogProps = {
    "aria-haspopup": hasVariants ? ("dialog" as const) : undefined,
    "aria-expanded": hasVariants ? open : undefined,
  };
  const iconOnly = touch && !label;
  return (
    <>
      <div ref={anchor} className={iconOnly ? "pointer-events-auto" : "pointer-events-auto w-full"}>
        {iconOnly ? (
          <IconButton
            icon="bag"
            variant="soft"
            size="sm"
            label={t("addToBag")}
            disabled={disabled}
            aria-busy={busy}
            onClick={trigger}
            {...dialogProps}
          />
        ) : (
          <Button
            variant="secondary"
            block
            size="sm"
            loading={busy && !open}
            disabled={disabled}
            iconStart={touch ? undefined : "bag"}
            onClick={trigger}
            {...dialogProps}
            className={label ? "gap-1 px-2" : "gap-1 px-2 [@media(hover:none)]:hidden"}
          >
            {label ?? t("addToBag")}
          </Button>
        )}
      </div>
      {picker !== "unopened" && (
        <VariantPickerSheet
          anchor={anchor}
          locale={locale}
          productId={id}
          price={price}
          compareAt={compareAt}
          open={open}
          busy={busy}
          onAdd={(choice) => void addChecked(choice)}
          onClose={() => setPicker("closed")}
          feedback={open ? toast : undefined}
        />
      )}
      {!open && message && createPortal(toast, document.body)}
      {flight && !reduced && <FlyToBag flight={flight} finish={finishFlight} />}
    </>
  );
}
