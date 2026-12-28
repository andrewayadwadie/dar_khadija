"use client";

import { formatTime } from "@dar-khadija/i18n";
import { ErrorScreen } from "@dar-khadija/ui";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { tellProblem } from "@/lib/problems";
import { Main } from "./Page";

/** What Next.js gives an error page. */
export interface BrokenPageProps {
  error: unknown;
  retry: () => void;
}

/** In the place of a page that broke. The time leads whoever looks after the website to the right report. */
export function BrokenPage({ error, retry }: BrokenPageProps) {
  const t = useTranslations("dashboard");
  const locale = useLocale();
  const [since] = useState(() => new Date());
  useEffect(() => tellProblem("Page", error), [error]);

  return (
    <Main>
      <ErrorScreen
        title={t("error.title")}
        text={t("error.text", { time: formatTime(since, locale) })}
        retryLabel={t("common.retry")}
        onRetry={retry}
        homeLabel={t("notFound.home")}
        homeHref={`/${locale}`}
      />
    </Main>
  );
}
