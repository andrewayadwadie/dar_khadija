"use client";

import { IconButton, LanguageSwitch, ThemeToggle } from "@dar-khadija/ui";
import { useLocale, useTranslations } from "next-intl";
import { DashboardSearch } from "./DashboardSearch";
import { AdminMenu } from "./AdminMenu";
import { MenuDrawer } from "./MenuDrawer";

/** Search, language, theme and the admin's own menu. The page's title is in the page. */
export function TopBar() {
  const t = useTranslations("dashboard");
  const searchHref = `/${useLocale()}/search`;

  return (
    <header className="flex h-15 items-center gap-1 border-b border-line bg-surface-raised px-4 lg:h-18 lg:gap-2 lg:px-8">
      <MenuDrawer />
      <div className="hidden w-95 lg:block">
        <DashboardSearch />
      </div>
      <div className="flex-1" />
      <IconButton icon="search" label={t("search")} href={searchHref} className="lg:hidden" />
      <LanguageSwitch variant="compact" />
      <ThemeToggle className="max-md:hidden" />
      <div className="border-line md:border-s md:ps-2">
        <AdminMenu />
      </div>
    </header>
  );
}
