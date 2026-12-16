import { isLocale, type Locale } from "@dar-khadija/i18n";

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

/** Anyone can write the "next" in a link, so only this app's own pages are accepted. */
export function safeReturnPath(next: string | null, locale: Locale) {
  const home = `/${locale}`;
  // Read it the way the browser will: "/\evil.test" and "/ar/..//evil.test" are other sites.
  const origin = "http://dashboard.invalid";
  if (!next?.startsWith("/") || !URL.canParse(next, origin)) return home;
  const url = new URL(next, origin);
  const isOwnPage =
    url.origin === origin && isLocale(url.pathname.split("/")[1]) && !isPublicPage(url.pathname);
  return isOwnPage ? url.pathname + url.search + url.hash : home;
}
