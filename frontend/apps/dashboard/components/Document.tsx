import { directionOf, type Locale } from "@dar-khadija/i18n";
import { MotionFallback } from "@dar-khadija/motion";
import { LocaleProvider, ThemeScript } from "@dar-khadija/ui";
import { fontVariables } from "@dar-khadija/ui/fonts";
import { NextIntlClientProvider } from "next-intl";
import { getMessages } from "next-intl/server";
import type { ReactNode } from "react";
import "@/app/globals.css";
import { SessionProvider } from "@/lib/auth/session-provider";
import { ToastProvider } from "./ToastProvider";

// Without it the dashboard calls its own address; see next.config.ts.
const apiUrl = process.env.NEXT_PUBLIC_API_URL ?? "";

/** The whole page. Used by the language layout, and by the 404 page that has no language. */
export async function Document({ locale, children }: { locale: Locale; children: ReactNode }) {
  const { dashboard } = await getMessages({ locale });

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
        <NextIntlClientProvider
          locale={locale}
          messages={{ dashboard }}
          timeZone="Africa/Cairo"
          formats={null}
        >
          <SessionProvider baseUrl={apiUrl}>
            <LocaleProvider locale={locale} cookieName="dk-admin-locale">
              <ToastProvider>{children}</ToastProvider>
            </LocaleProvider>
          </SessionProvider>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
