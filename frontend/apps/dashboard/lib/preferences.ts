import type { Locale } from "@dar-khadija/i18n";

const ONE_YEAR = 60 * 60 * 24 * 365;

/** What "/" opens next time. */
export function saveLocale(locale: Locale) {
  document.cookie = `dk-admin-locale=${locale}; path=/; max-age=${ONE_YEAR}; samesite=lax`;
}

export type ThemeChoice = "light" | "dark" | "system";

/** The profile has no theme when it follows the device. */
export const themeChoice = (saved: string | null | undefined): ThemeChoice =>
  saved === "light" || saved === "dark" ? saved : "system";
