"use client";

import { Icon, IconButton, LanguageSwitch, ThemeToggle } from "@dar-khadija/ui";
import { useLocale, useTranslations } from "next-intl";
import { AdminMenu } from "./AdminMenu";
import { MenuDrawer } from "./MenuDrawer";

/** Search, language, theme and the admin's own menu. The page's title is in the page. */
export function TopBar() {
  const t = useTranslations("dashboard");
  const searchHref = `/${useLocale()}/search`;

  return (
    <header className="flex h-15 items-center gap-1 border-b border-line bg-surface-raised px-4 lg:h-18 lg:gap-2 lg:px-8">
      <MenuDrawer />
      <form
        role="search"
        action={searchHref}
        className="hidden h-11 w-95 items-center gap-2.5 rounded-pill bg-surface-sunken px-4 text-ink-muted focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-focus lg:flex"
      >
        <Icon name="search" size={18} />
        <input
          type="search"
          name="q"
          aria-label={t("search")}
          placeholder={t("searchPlaceholder")}
          className="min-w-0 flex-1 bg-transparent text-body text-ink text-ellipsis outline-none placeholder:text-ink-muted"
        />
      </form>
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
