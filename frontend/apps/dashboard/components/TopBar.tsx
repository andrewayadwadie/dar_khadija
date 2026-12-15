import type { Locale } from "@dar-khadija/i18n";
import { Icon, IconButton, LanguageSwitch, ThemeToggle } from "@dar-khadija/ui";
import { Eye } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { MenuDrawer } from "./MenuDrawer";
import { Sidebar } from "./Sidebar";

const storefrontUrl = process.env.NEXT_PUBLIC_STOREFRONT_URL ?? "http://localhost:3000";

/** Notifications, the admin's name and signing out arrive with their features. */
export async function TopBar({ locale, title }: { locale: Locale; title: string }) {
  const t = await getTranslations({ locale, namespace: "dashboard" });
  const searchHref = `/${locale}/search`;
  const storeLink = (
    <a
      href={`${storefrontUrl}/${locale}`}
      className="inline-flex items-center gap-1.5 text-label text-accent-text hover:text-ink-heading"
    >
      <Icon name={Eye} size={18} />
      {t("viewStore")}
    </a>
  );

  return (
    <header className="flex min-h-15 items-center gap-2 border-b border-line bg-surface-raised px-4 py-2 lg:min-h-22 lg:gap-4 lg:px-8">
      <MenuDrawer footer={storeLink}>
        <Sidebar locale={locale} />
      </MenuDrawer>
      <h1 className="min-w-0 flex-1 truncate font-display text-heading-3 text-ink-heading lg:text-heading-2">
        {title}
      </h1>
      <form
        role="search"
        action={searchHref}
        className="hidden h-10 w-65 items-center gap-2 rounded-pill border border-line-strong px-3.5 text-ink-muted focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-focus xl:flex"
      >
        <Icon name="search" size={18} />
        <input
          type="search"
          name="q"
          aria-label={t("search")}
          placeholder={t("searchPlaceholder")}
          className="min-w-0 flex-1 bg-transparent text-label font-normal text-ink text-ellipsis outline-none placeholder:text-ink-muted"
        />
      </form>
      <IconButton icon="search" label={t("search")} href={searchHref} className="xl:hidden" />
      <div className="max-md:hidden">{storeLink}</div>
      <LanguageSwitch variant="compact" />
      <ThemeToggle className="max-md:hidden" />
    </header>
  );
}
