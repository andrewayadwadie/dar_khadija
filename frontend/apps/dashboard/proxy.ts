import { contentPolicy, POLICY_HEADER } from "@dar-khadija/config/security";
import { isLocale } from "@dar-khadija/i18n";
import { createLocaleProxy } from "@dar-khadija/i18n/routing";
import { NextRequest, NextResponse } from "next/server";
import { isPublicPage, SESSION_MARKER, signInPath } from "./lib/auth/return-path";
import { NONCE_HEADER } from "./lib/nonce";

const localeProxy = createLocaleProxy("dk-admin-locale");

/**
 * Every page gets a policy with a nonce of its own (016 FR-008), so a script that somebody manages to write into a page
 * does not run. Next.js reads the nonce from the policy of the request and puts it on its own scripts.
 */
export function proxy(request: NextRequest) {
  const nonce = btoa(crypto.randomUUID());
  const policy = contentPolicy({
    scripts: ["'self'", `'nonce-${nonce}'`, "'strict-dynamic'"],
    // Read when the dashboard starts. Without it the policy would block every picture of a product.
    imagesAddress: process.env.IMAGES_ADDRESS,
  });
  const headers = new Headers(request.headers);
  headers.set(NONCE_HEADER, nonce);
  headers.set(POLICY_HEADER, policy);

  const response = answer(new NextRequest(request.url, { headers }));
  response.headers.set(POLICY_HEADER, policy);
  return response;
}

/**
 * Without a session, pages lead to sign-in. This only saves the visitor a wait: the marker cookie
 * proves nothing, and the API checks every request itself.
 */
function answer(request: NextRequest) {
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
