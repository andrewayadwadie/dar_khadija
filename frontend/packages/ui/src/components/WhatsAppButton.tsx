"use client";

import { cx } from "../cx";
import { type Locale, useLocale } from "../locale/LocaleProvider";
import { whatsAppLink } from "../whats-app-link";
import { Icon } from "./Icon";

export interface WhatsAppButtonProps {
  /** International: "+201012345678". */
  phone: string;
  /** What the chat opens with, ready to be sent. Never with a name or a phone in it. */
  text?: string;
  locale?: Locale;
  className?: string;
}

/**
 * Floats over the page at the inline end. On a phone only its icon shows. The storefront keeps
 * focused controls clear of it: `data-whatsapp` widens the page's `scroll-padding` (globals.css).
 */
export function WhatsAppButton({ phone, text, locale, className }: WhatsAppButtonProps) {
  const { t } = useLocale(locale);

  return (
    // A landmark of its own: it belongs to no other part of the page.
    <aside aria-label={t("whatsApp")} data-whatsapp>
      <a
        href={whatsAppLink(phone, text)}
        target="_blank"
        rel="noopener noreferrer"
        className={cx(
          "fixed end-4 bottom-[calc(1rem+var(--sticky-bar-space,0px))] z-sticky inline-flex size-15 items-center justify-center gap-3 rounded-pill bg-success text-title text-surface-raised shadow-lg transition-[translate,bottom] duration-fast motion-reduce:transition-none motion-safe:hover:-translate-y-0.5 md:end-8 md:bottom-6 md:w-auto md:px-6",
          className,
        )}
      >
        <Icon name="whatsapp" size={28} />
        <span className="sr-only font-semibold md:not-sr-only">{t("orderOnWhatsApp")}</span>
      </a>
    </aside>
  );
}
