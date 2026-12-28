import { directionOf, type Locale } from "@dar-khadija/i18n";
import { MotionFallback } from "@dar-khadija/motion";
import { LocaleProvider, ThemeScript } from "@dar-khadija/ui";
import { fontVariables } from "@dar-khadija/ui/fonts";
import { NextIntlClientProvider } from "next-intl";
import { getMessages } from "next-intl/server";
import { headers } from "next/headers";
import type { ReactNode } from "react";
import "@/app/globals.css";
import { SessionProvider } from "@/lib/auth/session-provider";
import { NONCE_HEADER } from "@/lib/nonce";
import { ToastProvider } from "./ToastProvider";

/**
 * The whole page. Used by the language layout, and by the 404 page that has no language. Reading the nonce means that
 * every page is drawn for its request. They hold no data, so that costs little.
 */
export async function Document({ locale, children }: { locale: Locale; children: ReactNode }) {
  const { dashboard } = await getMessages({ locale });
  const nonce = (await headers()).get(NONCE_HEADER) ?? undefined;

  return (
    <html
      lang={locale}
      dir={directionOf(locale)}
      className={fontVariables}
      suppressHydrationWarning
    >
      <head>
        <ThemeScript nonce={nonce} />
        <MotionFallback />
      </head>
      <body>
        <NextIntlClientProvider
          locale={locale}
          messages={{ dashboard }}
          timeZone="Africa/Cairo"
          formats={null}
        >
          {/* Every call goes to the dashboard's own address; the policy of proxy.ts allows no other. */}
          <SessionProvider baseUrl="">
            <LocaleProvider locale={locale} cookieName="dk-admin-locale">
              <ToastProvider>{children}</ToastProvider>
            </LocaleProvider>
          </SessionProvider>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
