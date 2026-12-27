"use client";

import { directionOf } from "@dar-khadija/i18n";
import { ErrorScreen, ThemeScript } from "@dar-khadija/ui";
import { fontVariables } from "@dar-khadija/ui/fonts";
import { useEffect, useSyncExternalStore } from "react";
import { errorWords } from "@/lib/error-words";
import { tellProblem } from "@/lib/problems";
import "./globals.css";

const never = () => () => undefined;

/**
 * When even the menu and the footer cannot be drawn. Next.js also stores this page when building, where no address
 * says which language she reads.
 */
export default function GlobalError({ error, retry }: { error: unknown; retry: () => void }) {
  const path = useSyncExternalStore(
    never,
    () => window.location.pathname,
    () => "",
  );
  const locale = /^\/en(\/|$)/.test(path) ? "en" : "ar";
  const words = errorWords[locale];
  useEffect(() => tellProblem("Page", error), [error]);

  return (
    <html
      lang={locale}
      dir={directionOf(locale)}
      className={fontVariables}
      suppressHydrationWarning
    >
      <head>
        <title>{words.title}</title>
        <ThemeScript />
      </head>
      <body>
        <main className="flex min-h-dvh flex-col">
          <ErrorScreen
            title={words.title}
            text={words.text}
            retryLabel={words.retry}
            onRetry={retry}
            homeLabel={words.home}
            homeHref={`/${locale}`}
          />
        </main>
      </body>
    </html>
  );
}
