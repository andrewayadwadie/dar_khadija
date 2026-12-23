import { isLocale } from "@dar-khadija/i18n";
import { createLocaleProxy } from "@dar-khadija/i18n/routing";
import { type NextRequest, NextResponse } from "next/server";
import { SESSION_MARKER, signInPath } from "./lib/auth/returnPath";

const localeProxy = createLocaleProxy("dk-locale");

/**
 * Without a session the account pages lead to the sign-in (010). This only saves her a wait: the marker cookie
 * proves nothing, and the API checks every request itself.
 */
export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const [, locale, page] = pathname.split("/");

  if (isLocale(locale) && page === "account" && !request.cookies.has(SESSION_MARKER)) {
    const signIn = new URL(signInPath(locale, pathname + search), request.url);
    const response = NextResponse.redirect(signIn, 307);
    response.headers.set("cache-control", "no-store");
    return response;
  }

  return localeProxy(request);
}

export const config = {
  // Every page, but not Next.js's own files, and not /api, which has no language.
  matcher: ["/((?!_next/|api/).*)"],
};
