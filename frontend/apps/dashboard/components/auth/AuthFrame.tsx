import { formatNumber, type Locale } from "@dar-khadija/i18n";
import logoMark from "@dar-khadija/ui/brand/logo-mark-transparent.png";
import pattern from "@dar-khadija/ui/brand/pattern-background.png";
import { getTranslations } from "next-intl/server";
import Image from "next/image";
import type { ReactNode } from "react";
import { AuthHeader } from "./AuthHeader";

/** The pages before the dashboard: a narrow form, beside the brand on wide screens. */
export async function AuthFrame({ locale, children }: { locale: Locale; children: ReactNode }) {
  const t = await getTranslations({ locale, namespace: "dashboard.auth" });
  const year = formatNumber(new Date().getFullYear(), locale, { useGrouping: false });

  return (
    <div className="grid min-h-dvh bg-surface lg:grid-cols-2">
      <div className="flex flex-col px-4 py-6 sm:px-8 lg:px-12">
        <AuthHeader />
        <main
          id="content"
          className="mx-auto flex w-full max-w-drawer flex-1 flex-col justify-center gap-6 py-10"
        >
          {children}
        </main>
        <footer className="text-center text-body-sm text-ink-muted">{t("footer", { year })}</footer>
      </div>
      <aside className="sticky top-6 m-6 hidden h-[calc(100dvh-3rem)] place-items-center overflow-hidden rounded-xl bg-surface-brand lg:grid">
        <div className="absolute inset-0">
          <Image
            src={pattern}
            alt=""
            fill
            sizes="(min-width: 1024px) 50vw, 1px"
            className="object-cover"
          />
        </div>
        <div className="relative grid w-95 max-w-[calc(100%-3rem)] justify-items-center gap-3 rounded-lg bg-surface-raised px-10 py-11 text-center shadow-lg">
          <Image src={logoMark} alt="" height={120} className="h-30 w-auto" />
          <p className="font-display text-heading-2 text-ink-heading">{t("slogan")}</p>
          <p className="text-body text-ink-muted">{t("about")}</p>
        </div>
      </aside>
    </div>
  );
}
