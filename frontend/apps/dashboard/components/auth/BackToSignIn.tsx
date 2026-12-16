"use client";

import { useLocale, useTranslations } from "next-intl";
import Link from "next/link";

export function BackToSignIn() {
  const t = useTranslations("dashboard.auth");
  return (
    <Link
      href={`/${useLocale()}/login`}
      className="inline-flex min-h-6 items-center text-body text-ink-muted underline underline-offset-4 hover:text-ink"
    >
      {t("backToSignIn")}
    </Link>
  );
}
