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

/** Minutes and seconds that are left, always as wide: 09:05. */
export function formatCountdown(seconds: number, locale: Locale) {
  return [Math.floor(seconds / 60), seconds % 60]
    .map((part) => formatNumber(part, locale, { minimumIntegerDigits: 2 }))
    .join(":");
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

/** "١٤ ديسمبر", with the year only when it is another year than today's. */
export function formatShortDate(date: Date | string, locale: Locale, now = new Date()) {
  const day = new Date(date);
  const sameYear = cairoDay(day).slice(0, 4) === cairoDay(now).slice(0, 4);
  return new Intl.DateTimeFormat(dateLocale[locale], {
    day: "numeric",
    month: "long",
    ...(!sameYear && { year: "numeric" }),
    timeZone,
  }).format(day);
}

/** "السبت، ٢٦ ديسمبر ٢٠٢٦", for the day that a page is about. */
export function formatFullDate(date: Date | string, locale: Locale) {
  return new Intl.DateTimeFormat(dateLocale[locale], {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone,
  }).format(new Date(date));
}

/** "ديسمبر", with the year only when it is another year than today's. */
export function formatMonth(date: Date | string, locale: Locale, now = new Date()) {
  const day = new Date(date);
  const sameYear = cairoDay(day).slice(0, 4) === cairoDay(now).slice(0, 4);
  return new Intl.DateTimeFormat(dateLocale[locale], {
    month: "long",
    ...(!sameYear && { year: "numeric" }),
    timeZone,
  }).format(day);
}

/** "٩:١٥ م" */
export function formatTime(date: Date | string, locale: Locale) {
  return new Intl.DateTimeFormat(dateLocale[locale], {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
    timeZone,
  }).format(new Date(date));
}

/** The day in Cairo as "2026-12-14", the form that date inputs and the API use. */
export function cairoDay(date: Date | string) {
  return new Intl.DateTimeFormat("en-CA", { dateStyle: "short", timeZone }).format(new Date(date));
}

/** Takes E.164. Show the result with <Phone>, which keeps it left-to-right. */
export function formatPhone(phone: string) {
  return phone.replace(/^\+20(1\d|2)(\d{4})(\d{4})$/, "+20 $1 $2 $3");
}
