"use client";

import { cx, useLocale as useFormat } from "@dar-khadija/ui";
import { useLocale, useTranslations } from "next-intl";
import { type KeyboardEvent, type ReactNode, useId, useRef, useState } from "react";

export const contentLanguages = ["ar", "en"] as const;
export type ContentLanguage = (typeof contentLanguages)[number];

/** Each language is named in itself, as on the storefront's switch. */
const names: Record<ContentLanguage, string> = { ar: "العربية", en: "English" };

export const directionOf = (language: ContentLanguage) => (language === "ar" ? "rtl" : "ltr");

export interface BilingualFieldsProps {
  /** What the group holds: "Basics". Names the tab list. */
  label: string;
  /** The required fields of each language that are still empty. */
  missing: Record<ContentLanguage, readonly string[]>;
  /** The open language, when the form decides it, for example to show a field with a mistake. */
  language?: ContentLanguage;
  onLanguageChange?: (language: ContentLanguage) => void;
  /**
   * The fields of one language. Spread `text` on each field: its language and writing direction. The labels
   * stay in the dashboard's language and direction.
   */
  children: (
    language: ContentLanguage,
    text: { lang: ContentLanguage; dir: "rtl" | "ltr" },
  ) => ReactNode;
  className?: string;
}

/**
 * The Arabic and English fields of one group, one language at a time, as tabs. A dot on each tab says
 * whether that language still has empty required fields.
 */
export function BilingualFields({
  label,
  missing,
  language: chosen,
  onLanguageChange,
  children,
  className,
}: BilingualFieldsProps) {
  const t = useTranslations("dashboard.bilingual");
  const locale = useLocale();
  const { num } = useFormat(locale === "en" ? "en" : "ar");
  const isRtl = locale === "ar";
  const id = useId();
  const [own, setOwn] = useState<ContentLanguage>("ar");
  const language = chosen ?? own;
  const tabs = useRef<Partial<Record<ContentLanguage, HTMLButtonElement | null>>>({});

  function open(next: ContentLanguage, focus = false) {
    setOwn(next);
    onLanguageChange?.(next);
    if (focus) tabs.current[next]?.focus();
  }

  function onKeyDown(event: KeyboardEvent) {
    const at = contentLanguages.indexOf(language);
    const last = contentLanguages.length - 1;
    const forward = isRtl ? "ArrowLeft" : "ArrowRight";
    const back = isRtl ? "ArrowRight" : "ArrowLeft";
    const to =
      event.key === forward
        ? at === last
          ? 0
          : at + 1
        : event.key === back
          ? at === 0
            ? last
            : at - 1
          : event.key === "Home"
            ? 0
            : event.key === "End"
              ? last
              : null;
    if (to === null) return;
    event.preventDefault();
    open(contentLanguages[to] ?? "ar", true);
  }

  return (
    <div className={cx("grid gap-5", className)}>
      <div
        role="tablist"
        aria-label={label}
        onKeyDown={onKeyDown}
        className="flex gap-0.5 justify-self-start rounded-pill bg-surface-sunken p-0.75"
      >
        {contentLanguages.map((each) => {
          const count = missing[each].length;
          const isOpen = each === language;
          return (
            <button
              key={each}
              ref={(node) => {
                tabs.current[each] = node;
              }}
              type="button"
              role="tab"
              id={`${id}-${each}-tab`}
              aria-selected={isOpen}
              aria-controls={`${id}-${each}`}
              tabIndex={isOpen ? 0 : -1}
              onClick={() => open(each)}
              className={cx(
                "inline-flex h-8.5 items-center gap-2 rounded-pill px-4 text-label font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus",
                isOpen ? "bg-surface-raised text-ink shadow-xs" : "text-ink-muted hover:text-ink",
              )}
            >
              <span lang={each}>{names[each]}</span>{" "}
              <span
                aria-hidden
                data-dot={count > 0 ? "missing" : "complete"}
                className={cx("size-2 rounded-full", count > 0 ? "bg-warning" : "bg-success")}
              />
              <span className="sr-only">
                {count > 0 ? t("missing", { count, n: num(count) }) : t("complete")}
              </span>
            </button>
          );
        })}
      </div>
      <div
        role="tabpanel"
        id={`${id}-${language}`}
        aria-labelledby={`${id}-${language}-tab`}
        className="grid gap-5"
      >
        {children(language, { lang: language, dir: directionOf(language) })}
      </div>
    </div>
  );
}
