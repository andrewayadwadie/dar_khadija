import { contentPolicy, POLICY_HEADER, securityHeaders } from "@dar-khadija/config/security";

/** The bot check of the contact form (014). On every page, because she can come to the form from any of them. */
const TURNSTILE = "https://challenges.cloudflare.com";

/**
 * The headers of every answer of the shop. Next.js writes scripts of its own into its cached pages, so inline scripts
 * stay possible: a nonce would make every page dynamic. What guards against foreign ones is that only HTML from the
 * API's sanitizer and escaped JSON-LD reach a page.
 */
export const shopHeaders = (imagesAddress?: string) => [
  ...securityHeaders,
  {
    key: POLICY_HEADER,
    value: contentPolicy({
      scripts: ["'self'", "'unsafe-inline'", TURNSTILE],
      frames: [TURNSTILE],
      imagesAddress,
    }),
  },
];
