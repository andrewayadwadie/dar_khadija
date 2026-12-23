import { type Locale, safeReturnPath } from "@dar-khadija/i18n";

/** The sign-in page, which brings her back to the page she is on now. */
export function signInHere(locale: Locale) {
  const { pathname, search, hash } = window.location;
  const signIn = `/${locale}/login`;
  // She is there already, and its address knows where she came from.
  if (pathname === signIn) return signIn + search;
  return signInPath(locale, pathname + search + hash);
}

export const signInPath = (locale: Locale, returnTo: string) =>
  `/${locale}/login?${new URLSearchParams({ returnTo })}`;

/**
 * Opens the page she came from before signing in. It is loaded afresh, so nothing of the guest stays in memory,
 * and "back" does not lead to the sign-in.
 */
export function returnFromSignIn(locale: Locale) {
  const returnTo = new URLSearchParams(window.location.search).get("returnTo");
  window.location.replace(
    safeReturnPath(returnTo, locale, (path) => path.split("/")[2] === "login"),
  );
}
