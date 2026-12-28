import { isLocale } from "@dar-khadija/i18n";
import { createLocaleProxy } from "@dar-khadija/i18n/routing";
import { type NextRequest, NextResponse } from "next/server";
import { SESSION_MARKER, signInPath } from "./lib/auth/returnPath";

const localeProxy = createLocaleProxy("dk-locale");

/** Only for a signed-in customer: her account (010) and the checkout (011). */
const customerPages = ["account", "checkout"];

/**
 * Without a session these pages lead to the sign-in, which brings her back. This only saves her a wait: the marker cookie
 * proves nothing, and the API checks every request itself.
 */
export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const [, locale, page] = pathname.split("/");

  if (
    isLocale(locale) &&
    customerPages.includes(page ?? "") &&
    !request.cookies.has(SESSION_MARKER)
  ) {
    const signIn = new URL(signInPath(locale, pathname + search), request.url);
    const response = NextResponse.redirect(signIn, 307);
    response.headers.set("cache-control", "no-store");
    return response;
  }

  return localeProxy(request);
}

export const config = {
  // Only localized pages. Crawlers and health checks use the same address in every language.
  matcher: ["/((?!_next/|api/|share[.]jpg$|health$|robots[.]txt$|sitemap[.]xml$|sitemap/).*)"],
};
