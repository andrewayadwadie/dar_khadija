import type { Locale } from "@dar-khadija/i18n";
import { clearRecentlyViewed } from "@/lib/recently-viewed";
import { signInHere } from "./returnPath";
import { saveCode } from "./signInSteps";

/** A code belongs to the customer who asked for it, and its step shows a phone. */
function forgetCodes() {
  saveCode("phone");
  saveCode("deletion");
}

/**
 * Opens the shop as a guest, after she logged out or deleted her account. The page is loaded afresh, so nothing of
 * hers stays in memory, and "back" does not lead to her account.
 */
export function leaveAccount(locale: Locale) {
  forgetCodes();
  clearRecentlyViewed();
  window.location.replace(`/${locale}`);
}

/** Her sign-in is over while a page of her account is open. She comes back to that page. */
export function askToSignIn(locale: Locale) {
  forgetCodes();
  window.location.replace(signInHere(locale));
}
