import type { BrowserContext } from "@playwright/test";

declare global {
  interface Window {
    reportRefused: (text: string) => Promise<void>;
  }
}

/**
 * What the content security policy of a page has refused, on every page and in every frame of this browser. Call it
 * before the first page opens. The list grows while the pages are used.
 */
export async function watchPolicy(context: BrowserContext) {
  const refused: string[] = [];
  await context.exposeBinding("reportRefused", (_source, text: string) => void refused.push(text));
  await context.addInitScript(() =>
    document.addEventListener("securitypolicyviolation", (event) => {
      const { effectiveDirective, blockedURI } = event;
      void window.reportRefused(`${effectiveDirective} ${blockedURI} on ${location.pathname}`);
    }),
  );
  return refused;
}
