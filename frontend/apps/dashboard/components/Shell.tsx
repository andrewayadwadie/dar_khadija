import { SearchTextProvider } from "@/lib/search-text";
import type { Locale } from "@dar-khadija/i18n";
import { SkipLink } from "@dar-khadija/ui";
import { getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { PageGuard, type PageGuardProps } from "./PageGuard";
import { Sidebar } from "./Sidebar";
import { TopBar } from "./TopBar";

export interface ShellProps extends Pick<PageGuardProps, "whileLoading"> {
  locale: Locale;
  children: ReactNode;
}

/** The sidebar beside the page, and the top bar above it. */
export async function Shell({ locale, whileLoading, children }: ShellProps) {
  const t = await getTranslations({ locale, namespace: "dashboard" });

  return (
    <div className="flex min-h-dvh bg-surface">
      <SkipLink>{t("skipToContent")}</SkipLink>
      <aside className="sticky top-0 hidden h-dvh w-64 flex-none overflow-y-auto border-e border-line bg-surface-raised lg:block">
        <Sidebar />
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <SearchTextProvider>
          <TopBar />
          <PageGuard whileLoading={whileLoading}>{children}</PageGuard>
        </SearchTextProvider>
      </div>
    </div>
  );
}
