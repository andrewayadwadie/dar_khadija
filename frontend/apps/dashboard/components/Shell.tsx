import type { Locale } from "@dar-khadija/i18n";
import { SkipLink } from "@dar-khadija/ui";
import { getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { Sidebar } from "./Sidebar";

/** The sidebar beside the page. */
export async function Shell({ locale, children }: { locale: Locale; children: ReactNode }) {
  const t = await getTranslations({ locale, namespace: "dashboard" });

  return (
    <div className="flex min-h-dvh bg-surface-sunken">
      <SkipLink>{t("skipToContent")}</SkipLink>
      <div className="sticky top-0 hidden h-dvh w-64 flex-none overflow-y-auto border-e border-line bg-surface-raised lg:block">
        <Sidebar locale={locale} />
      </div>
      <div className="flex min-w-0 flex-1 flex-col">{children}</div>
    </div>
  );
}
