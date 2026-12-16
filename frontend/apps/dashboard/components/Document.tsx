import { directionOf, type Locale } from "@dar-khadija/i18n";
import { MotionFallback } from "@dar-khadija/motion";
import { LocaleProvider, ThemeScript } from "@dar-khadija/ui";
import { fontVariables } from "@dar-khadija/ui/fonts";
import type { ReactNode } from "react";
import "@/app/globals.css";
import { SessionProvider } from "@/lib/auth/session-provider";

// Without it the dashboard calls its own address; see next.config.ts.
const apiUrl = process.env.NEXT_PUBLIC_API_URL ?? "";

/** The whole page. Used by the language layout, and by the 404 page that has no language. */
export function Document({ locale, children }: { locale: Locale; children: ReactNode }) {
  return (
    <html
      lang={locale}
      dir={directionOf(locale)}
      className={fontVariables}
      suppressHydrationWarning
    >
      <head>
        <ThemeScript />
        <MotionFallback />
      </head>
      <body>
        <SessionProvider baseUrl={apiUrl}>
          <LocaleProvider locale={locale} cookieName="dk-admin-locale">
            {children}
          </LocaleProvider>
        </SessionProvider>
      </body>
    </html>
  );
}
