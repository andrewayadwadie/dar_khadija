import { safeReturnPath as sharedReturnPath, type Locale } from "@dar-khadija/i18n";

/** Pages that work without a session. */
const PUBLIC_PAGES = ["login", "two-factor", "two-factor-setup", "change-password", "gallery"];

/** Set by the API next to the refresh cookie. It holds no secret. */
export const SESSION_MARKER = "dk_admin_session";

export function isPublicPage(pathname: string) {
  return PUBLIC_PAGES.includes(pathname.split("/")[2] ?? "");
}

/** The sign-in page, which afterwards returns to the given page. */
export function signInPath(locale: Locale, from: string) {
  const path = `/${locale}/login`;
  return from === `/${locale}` ? path : `${path}?${new URLSearchParams({ next: from })}`;
}

export function safeReturnPath(next: string | null, locale: Locale) {
  return sharedReturnPath(next, locale, isPublicPage);
}
