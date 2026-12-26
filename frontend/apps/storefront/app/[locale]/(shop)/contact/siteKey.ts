/** Of Cloudflare: everyone passes, also on localhost. The API takes its token only in development. */
const TEST_KEY = "1x00000000000000000000AA";

let hasWarned = false;

/**
 * Which Turnstile widget checks the contact form. The page is drawn for the first time during the build, so
 * TURNSTILE_SITE_KEY is needed there and at the start. Null: the form works, and its messages are marked "not checked".
 */
export function turnstileSiteKey(): string | null {
  if (process.env.TURNSTILE_SITE_KEY) return process.env.TURNSTILE_SITE_KEY;
  if (process.env.NODE_ENV === "development") return TEST_KEY;
  if (!hasWarned) {
    hasWarned = true;
    console.warn("TURNSTILE_SITE_KEY is not set, so nobody checks who sends the contact form.");
  }
  return null;
}
