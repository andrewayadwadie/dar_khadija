import { defineRouting } from "next-intl/routing";
import { type NextRequest, NextResponse } from "next/server";
import { defaultLocale, isLocale, type Locale, locales } from "./locale";

/** Each app has its own cookie, because cookies on localhost are shared between ports. */
export type LocaleCookie = "dk-locale" | "dk-admin-locale";

export const routing = defineRouting({
  locales,
  defaultLocale,
  localePrefix: "always",
  localeDetection: false,
  // Only LanguageSwitch saves the choice.
  localeCookie: false,
});

/** Tells the 404 page, which has no address of its own, which language to use. */
export const LOCALE_HEADER = "x-dk-locale";

/**
 * "/" goes to the saved language, or to Arabic. The browser language is never read.
 * An address without a supported language gets the Arabic 404 page.
 */
export function createLocaleProxy(cookieName: LocaleCookie) {
  return function proxy(request: NextRequest) {
    const url = request.nextUrl.clone();

    if (url.pathname === "/") {
      const saved = request.cookies.get(cookieName)?.value;
      url.pathname = `/${isLocale(saved) ? saved : defaultLocale}`;
      const response = NextResponse.redirect(url, 307);
      response.headers.set("cache-control", "no-store");
      return response;
    }

    const requested = url.pathname.split("/")[1];
    const locale = isLocale(requested) ? requested : defaultLocale;
    const headers = new Headers(request.headers);
    headers.set(LOCALE_HEADER, locale);
    if (isLocale(requested)) return NextResponse.next({ request: { headers } });

    // No page has this address, so Next.js answers with app/global-not-found.tsx and status 404.
    url.pathname = `/${defaultLocale}/-/not-found`;
    return NextResponse.rewrite(url, { request: { headers } });
  };
}

/** The same page in another language. An address without a language goes to the home page. */
export function switchLocalePath(pathname: string, next: Locale) {
  const [, current, ...rest] = pathname.split("/");
  return isLocale(current) ? ["", next, ...rest].join("/") : `/${next}`;
}
