"use client";

import { cairoDay, formatShortDate, formatTime } from "@dar-khadija/i18n";
import { useLocale } from "@dar-khadija/ui";
import { useTranslations } from "next-intl";

const ONE_DAY = 24 * 60 * 60 * 1000;

/** "Today 10:42 am", "Yesterday 9:15 pm" or "14 December", in Cairo time. */
export function useWhen() {
  const t = useTranslations("dashboard.common");
  const { lang } = useLocale();

  return (date: string) => {
    const now = new Date();
    const day = cairoDay(date);
    const time = formatTime(date, lang);
    if (day === cairoDay(now)) return t("today", { time });
    if (day === cairoDay(new Date(now.getTime() - ONE_DAY))) return t("yesterday", { time });
    return formatShortDate(date, lang);
  };
}
