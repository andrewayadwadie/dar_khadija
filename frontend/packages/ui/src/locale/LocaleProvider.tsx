"use client";

import {
  defaultLocale,
  directionOf,
  formatMoney,
  formatNumber,
  type Locale as Lang,
} from "@dar-khadija/i18n";
import type { LocaleCookie } from "@dar-khadija/i18n/routing";
import { createContext, type ReactNode, useContext, useMemo } from "react";
import { type StringKey, strings } from "./strings";

/** 'ar' (RTL, default) or 'en' (LTR); 'ar-EG' and 'en-EG' also accepted. */
export type Locale = Lang | "ar-EG" | "en-EG";
type Digits = "arab" | "latn";

export interface LocaleValue {
  lang: Lang;
  dir: "rtl" | "ltr";
  t(key: StringKey): string;
  num(value: number, options?: Intl.NumberFormatOptions): string;
  /** Egyptian pounds; the second value only replaces the "EGP" label. */
  money(amount: number, currency?: string): string;
  /** Where LanguageSwitch saves the choice. Without it the choice is not saved. */
  cookieName?: LocaleCookie;
  onLocaleChange?: (next: Lang) => void;
}

export interface LocaleProviderProps {
  locale?: Locale;
  digits?: Digits;
  cookieName?: LocaleCookie;
  /** Replaces the normal switch, which opens the same page in the other language. */
  onLocaleChange?: (next: Lang) => void;
  children?: ReactNode;
}

const LocaleContext = createContext<LocaleValue | null>(null);

function createValue(locale: Locale, digits?: Digits): LocaleValue {
  const lang: Lang = locale.startsWith("en") ? "en" : "ar";
  const numbers = digits && { numberingSystem: digits };
  return {
    lang,
    dir: directionOf(lang),
    t: (key) => strings[lang][key],
    num: (value, options) => formatNumber(value, lang, { ...numbers, ...options }),
    money: (amount, currency) => formatMoney(amount, lang, numbers, currency),
  };
}

/** Tells the components which language they are in. The page itself sets <html lang dir>. */
export function LocaleProvider({
  locale = defaultLocale,
  digits,
  cookieName,
  onLocaleChange,
  children,
}: LocaleProviderProps) {
  const value = useMemo(
    () => ({ ...createValue(locale, digits), cookieName, onLocaleChange }),
    [locale, digits, cookieName, onLocaleChange],
  );
  return <LocaleContext value={value}>{children}</LocaleContext>;
}

/** A component's own locale prop wins over the provider. */
export function useLocale(locale?: Locale): LocaleValue {
  const context = useContext(LocaleContext);
  return useMemo(() => {
    if (!locale) return context ?? createValue(defaultLocale);
    return { ...context, ...createValue(locale) };
  }, [context, locale]);
}
