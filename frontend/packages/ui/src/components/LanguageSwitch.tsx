"use client";

import { type Locale as Lang, locales } from "@dar-khadija/i18n";
import { switchLocalePath } from "@dar-khadija/i18n/routing";
import { usePathname } from "next/navigation";
import type { MouseEvent } from "react";
import { cx } from "../cx";
import { type Locale, useLocale } from "../locale/LocaleProvider";
import { Icon } from "./Icon";

export interface LanguageSwitchProps {
  /** The first two show the other language; segmented shows both. */
  variant?: "button" | "compact" | "segmented";
  onChange?: (next: Lang) => void;
  locale?: Locale;
  className?: string;
}

const ONE_YEAR = 60 * 60 * 24 * 365;
const names = { ar: "العربية", en: "English" };

/**
 * Real links, so they work without JavaScript. They load the page again on purpose:
 * the language and direction of the whole document change.
 */
export function LanguageSwitch({
  variant = "button",
  onChange,
  locale,
  className,
}: LanguageSwitchProps) {
  const { lang, t, cookieName, onLocaleChange } = useLocale(locale);
  const pathname = usePathname();
  const change = onChange ?? onLocaleChange;

  function linkTo(next: Lang) {
    return {
      href: switchLocalePath(pathname, next),
      hrefLang: next,
      onClick(event: MouseEvent<HTMLAnchorElement>) {
        if (change) {
          event.preventDefault();
          change(next);
          return;
        }
        if (cookieName) {
          document.cookie = `${cookieName}=${next}; path=/; max-age=${ONE_YEAR}; samesite=lax`;
        }
        // The server does not know the query string of a prebuilt page, so it is added here.
        event.currentTarget.search = window.location.search;
      },
    };
  }

  if (variant === "segmented") {
    return (
      <div
        role="group"
        aria-label={t("language")}
        className={cx("inline-flex gap-0.5 rounded-pill bg-surface-sunken p-[3px]", className)}
      >
        {locales.map((item) => (
          <a
            key={item}
            {...linkTo(item)}
            lang={item}
            aria-current={item === lang || undefined}
            className="inline-flex h-8.5 items-center rounded-pill px-4 text-label font-semibold text-ink-muted aria-[current]:bg-surface-raised aria-[current]:text-ink aria-[current]:shadow-xs"
          >
            {names[item]}
          </a>
        ))}
      </div>
    );
  }

  const other = lang === "ar" ? "en" : "ar";
  const compact = variant === "compact";
  return (
    <a
      {...linkTo(other)}
      title={t("otherLanguage")}
      className={cx(
        "inline-flex items-center gap-1.5 rounded-pill border-[1.5px] px-3 text-label font-semibold whitespace-nowrap text-ink hover:bg-surface-sunken",
        compact ? "h-9 border-transparent" : "h-10 border-line-strong",
        className,
      )}
    >
      <Icon name="globe" size={18} />
      <span className="sr-only">{t("language")}: </span>
      <span lang={other}>{t(compact ? "otherLanguageShort" : "otherLanguage")}</span>
      {compact && (
        <span lang={other} className="sr-only">
          {t("otherLanguage")}
        </span>
      )}
    </a>
  );
}
