"use client";

import type { Locale } from "@dar-khadija/i18n";
import { Button, Drawer, IconButton, useLocale } from "@dar-khadija/ui";
import { useTranslations } from "next-intl";
import type { MouseEvent } from "react";
import { CartView } from "./CartView";

export interface CartDrawerProps {
  open: boolean;
  onClose: () => void;
  locale: Locale;
  cartHref: string;
  /** Counts the openings: each reads the bag again. */
  visit: number;
}

/** The bag over any page (009, FR-007). Its one primary button leads to the checkout (011). */
export function CartDrawer({ open, onClose, locale, cartHref, visit }: CartDrawerProps) {
  const t = useTranslations("storefront.cart");
  const { t: ui } = useLocale(locale);

  /** A link that is followed here leaves the drawer behind; a new tab keeps it. */
  function follow(event: MouseEvent) {
    const link = event.target instanceof Element && event.target.closest("a");
    // The checkout takes no presses while a change of the bag is on its way.
    if (!link || link.ariaDisabled === "true") return;
    if (!event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) onClose();
  }

  return (
    <Drawer open={open} onClose={onClose} label={t("title")}>
      <div className="flex min-h-full flex-col" onClick={follow}>
        <header className="sticky top-0 z-2 flex items-center justify-between gap-4 border-b border-line bg-surface-raised px-5 py-3">
          <h2 className="font-display text-heading-3 text-ink-heading">{t("title")}</h2>
          <IconButton icon="close" label={ui("close")} onClick={onClose} />
        </header>
        <div className="flex flex-1 flex-col px-5 pt-1">
          <CartView
            key={visit}
            locale={locale}
            layout="drawer"
            open={open}
            action={
              <Button href={cartHref} variant="secondary" size="lg" block>
                {t("view")}
              </Button>
            }
          />
        </div>
      </div>
    </Drawer>
  );
}
