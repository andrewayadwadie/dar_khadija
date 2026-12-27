"use client";

import { directionOf, formatTime } from "@dar-khadija/i18n";
import { ErrorScreen, ThemeScript } from "@dar-khadija/ui";
import { fontVariables } from "@dar-khadija/ui/fonts";
import { useEffect, useState, useSyncExternalStore } from "react";
import type { BrokenPageProps } from "@/components/BrokenPage";
import { errorWords } from "@/lib/error-words";
import { tellProblem } from "@/lib/problems";
import "./globals.css";

const never = () => () => undefined;

/**
 * When even [locale]/error.tsx cannot be drawn. Next.js also stores this page when building, where no address says
 * which language to use, and where the time would be that of the build.
 */
export default function GlobalError({ error, retry }: BrokenPageProps) {
  const path = useSyncExternalStore(
    never,
    () => window.location.pathname,
    () => "",
  );
  const [since] = useState(() => new Date());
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
        <main className="flex min-h-dvh flex-col bg-surface">
          <ErrorScreen
            title={words.title}
            text={path ? `${words.text}: ${formatTime(since, locale)}.` : `${words.text}.`}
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
