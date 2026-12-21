"use client";

import type { Locale } from "@dar-khadija/i18n";
import { animate, useReducedMotionSafe } from "@dar-khadija/motion";
import { Button, IconButton, Toast, useTouchControls } from "@dar-khadija/ui";
import { useQueryClient } from "@tanstack/react-query";
import Image from "next/image";
import { useTranslations } from "next-intl";
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useAddToCart } from "@/lib/shop/ShopProvider";
import { variantAvailability, VariantPickerSheet } from "../variant-picker/VariantPickerSheet";

interface QuickAddProps {
  id: number;
  locale: Locale;
  price: number;
  compareAt?: number;
  href: string;
  inStock: boolean;
  hasVariants: boolean;
  defaultVariantId: number | null;
}

interface Flight {
  url: string;
  from: DOMRect;
  x: number;
  y: number;
}

function flightFrom(trigger: HTMLElement): Flight | null {
  const cover = trigger.closest("article")?.querySelector<HTMLImageElement>("[data-card-cover]");
  const target = document.querySelector<HTMLElement>("[data-cart-target]");
  if (!cover?.currentSrc || !target) return null;
  const from = cover.getBoundingClientRect();
  const to = target.getBoundingClientRect();
  if (!from.width || !to.width) return null;
  const headerTop = target.closest("header")?.getBoundingClientRect().top ?? 0;
  return {
    url: cover.currentSrc,
    from,
    x: to.x + to.width / 2 - (from.x + from.width / 2),
    y: Math.max(to.y, headerTop) + to.height / 2 - (from.y + from.height / 2),
  };
}

function FlyToBag({ flight, finish }: { flight: Flight; finish: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!ref.current) return;
    const motion = animate(
      ref.current,
      {
        x: [0, flight.x],
        y: [0, flight.y],
        scale: [1, 0.12],
        opacity: [1, 1, 0],
      },
      { duration: 0.5, ease: "easeInOut", onComplete: finish },
    );
    return () => motion.stop();
  }, [flight, finish]);
  const rtl = document.documentElement.dir === "rtl";
  return createPortal(
    <div
      ref={ref}
      data-cart-flight
      aria-hidden
      className="pointer-events-none fixed z-toast overflow-hidden rounded-md"
      style={{
        insetBlockStart: flight.from.y,
        insetInlineStart: rtl ? window.innerWidth - flight.from.right : flight.from.x,
        width: flight.from.width,
        height: flight.from.height,
      }}
    >
      <Image src={flight.url} alt="" fill unoptimized className="object-cover" />
    </div>,
    document.body,
  );
}

export function QuickAdd({
  id,
  locale,
  price,
  compareAt,
  href,
  inStock,
  hasVariants,
  defaultVariantId,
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
  const [message, setMessage] = useState<"soldOutNow" | "loadError" | null>(null);
  const [flight, setFlight] = useState<Flight | null>(null);
  const open = picker === "open";
  const finishFlight = useCallback(() => setFlight(null), []);

  async function addChecked(variantId: number) {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setMessage(null);
    try {
      const current = await queryClient.fetchQuery({
        ...variantAvailability(id, locale),
        staleTime: 0,
        retry: false,
      });
      if (!current.variants.some((variant) => variant.id === variantId && variant.inStock)) {
        setMessage("soldOutNow");
        return;
      }

      const thumbnail = !reduced && anchor.current ? flightFrom(anchor.current) : null;
      await add(variantId, 1);
      setFlight(thumbnail);
      if (open) setPicker("closed");
    } catch {
      setMessage("loadError");
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  function trigger() {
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
  return (
    <>
      <div ref={anchor} className={touch ? "pointer-events-auto" : "pointer-events-auto w-full"}>
        {touch ? (
          <IconButton
            icon="bag"
            variant="soft"
            size="sm"
            label={t("addToBag")}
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
            iconStart="bag"
            onClick={trigger}
            {...dialogProps}
            className="gap-1 px-2 [@media(hover:none)]:hidden"
          >
            {t("addToBag")}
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
