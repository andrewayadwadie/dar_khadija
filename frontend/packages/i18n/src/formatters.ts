import type { Locale } from "./locale";

const timeZone = "Africa/Cairo";
const numberLocale = { ar: "ar-EG", en: "en-EG" } as const;
const dateLocale = { ar: "ar-EG", en: "en-GB" } as const;
const currency = { ar: "ج.م", en: "EGP" } as const;

/** Arabic-Indic digits in Arabic, Latin digits in English. */
export function formatNumber(value: number, locale: Locale, options?: Intl.NumberFormatOptions) {
  return new Intl.NumberFormat(numberLocale[locale], {
    maximumFractionDigits: 2,
    ...options,
  }).format(value);
}

/** Egyptian pounds. Piastres are shown only when there are some. */
export function formatMoney(
  amount: number,
  locale: Locale,
  options?: Intl.NumberFormatOptions,
  label: string = currency[locale],
) {
  const minimumFractionDigits = Number.isInteger(amount) ? 0 : 2;
  return `${formatNumber(amount, locale, { minimumFractionDigits, ...options })} ${label}`;
}

export function formatDate(date: Date | string, locale: Locale) {
  return new Intl.DateTimeFormat(dateLocale[locale], { dateStyle: "long", timeZone }).format(
    new Date(date),
  );
}

/** Takes E.164. Show the result with <Phone>, which keeps it left-to-right. */
export function formatPhone(phone: string) {
  return phone.replace(/^\+20(1\d)(\d{4})(\d{4})$/, "+20 $1 $2 $3");
}
