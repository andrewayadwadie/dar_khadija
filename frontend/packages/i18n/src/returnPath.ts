import { isLocale, type Locale } from "./locale";

/**
 * Where to go after signing in. Anyone can write that part of a link, so only this app's own pages are accepted,
 * and not those the app excludes, such as the sign-in itself.
 */
export function safeReturnPath(
  next: string | null,
  locale: Locale,
  isExcluded: (pathname: string) => boolean,
) {
  const home = `/${locale}`;
  // Read it the way the browser will: "/\evil.test" and "/ar/..//evil.test" are other sites.
  const origin = "http://app.invalid";
  if (!next?.startsWith("/") || !URL.canParse(next, origin)) return home;
  const url = new URL(next, origin);
  const isOwnPage =
    url.origin === origin && isLocale(url.pathname.split("/")[1]) && !isExcluded(url.pathname);
  return isOwnPage ? url.pathname + url.search + url.hash : home;
}
