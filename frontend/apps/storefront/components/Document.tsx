import { ApiProvider } from "@dar-khadija/api-client";
import { directionOf, type Locale } from "@dar-khadija/i18n";
import { MotionFallback } from "@dar-khadija/motion";
import { LocaleProvider, ThemeScript } from "@dar-khadija/ui";
import { fontVariables } from "@dar-khadija/ui/fonts";
import type { ReactNode } from "react";
import "@/app/globals.css";

/** The whole page. Used by the language layout, and by the 404 page that has no language. */
export function Document({ locale, children }: { locale: Locale; children: ReactNode }) {
  return (
    <html
      lang={locale}
      dir={directionOf(locale)}
      className={fontVariables}
      // For lib/visits.ts. The running shop draws every page again, so it is needed at the start and not in the build.
      data-visits={process.env.ANALYTICS_WEBSITE_ID || undefined}
      suppressHydrationWarning
    >
      <head>
        <ThemeScript />
        <MotionFallback />
      </head>
      <body>
        {/* Every call goes to the shop's own address, which hands it to the API. */}
        <ApiProvider baseUrl="">
          <LocaleProvider locale={locale} cookieName="dk-locale">
            {children}
          </LocaleProvider>
        </ApiProvider>
      </body>
    </html>
  );
}
