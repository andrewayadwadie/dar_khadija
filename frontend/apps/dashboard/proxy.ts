import { isLocale } from "@dar-khadija/i18n";
import { createLocaleProxy } from "@dar-khadija/i18n/routing";
import { type NextRequest, NextResponse } from "next/server";
import { isPublicPage, SESSION_MARKER, signInPath } from "./lib/auth/return-path";

const localeProxy = createLocaleProxy("dk-admin-locale");

/**
 * Without a session, pages lead to sign-in. This only saves the visitor a wait: the marker cookie
 * proves nothing, and the API checks every request itself.
 */
export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const locale = pathname.split("/")[1];

  if (isLocale(locale) && !isPublicPage(pathname) && !request.cookies.has(SESSION_MARKER)) {
    const response = NextResponse.redirect(
      new URL(signInPath(locale, pathname + search), request.url),
      307,
    );
    response.headers.set("cache-control", "no-store");
    return response;
  }

  return localeProxy(request);
}

export const config = {
  // Every page, but not Next.js's own files or the calls that next.config.ts forwards to the API.
  matcher: ["/((?!_next/|api/).*)"],
};
