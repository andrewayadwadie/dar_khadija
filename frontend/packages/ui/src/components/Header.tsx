"use client";

import Image, { type StaticImageData } from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import logoMark from "../../brand/logo-mark-transparent.png";
import { type Locale, useLocale } from "../locale/LocaleProvider";
import { CategoryMenu } from "./CategoryMenu";
import { HomePending, type NavLink } from "./header-links";
import { Icon, type IconProps } from "./Icon";
import { IconButton } from "./IconButton";
import { LanguageSwitch } from "./LanguageSwitch";
import { MobileMenu } from "./MobileMenu";
import { ThemeToggle } from "./ThemeToggle";

export type { NavLink } from "./header-links";

export interface HeaderProps {
  logoSrc?: string | StaticImageData;
  brandName?: string;
  homeHref: string;
  nav?: NavLink[];
  /** Extra links at the end of the mobile menu. */
  menuLinks?: (NavLink & { icon: IconProps["name"] })[];
  searchHref: string;
  accountHref: string;
  wishHref: string;
  cartHref: string;
  cartCount?: number;
  wishCount?: number;
  searchPlaceholder?: string;
  languageSwitch?: boolean;
  themeToggle?: boolean;
  locale?: Locale;
}

export function Header({
  logoSrc = logoMark,
  brandName,
  homeHref,
  nav = [],
  menuLinks = [],
  searchHref,
  accountHref,
  wishHref,
  cartHref,
  cartCount,
  wishCount,
  searchPlaceholder,
  languageSwitch = true,
  themeToggle = true,
  locale,
}: HeaderProps) {
  const { t } = useLocale(locale);
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);
  const closeMenu = () => setMenuOpen(false);
  const links = nav.map((link) => ({ ...link, active: link.active ?? link.href === pathname }));

  return (
    <header className="sticky top-0 z-sticky border-b border-line bg-surface-raised">
      <div className="relative mx-auto flex h-15 max-w-max items-center gap-2 px-4 xl:h-(--header-height) xl:gap-6 xl:px-6">
        <IconButton
          icon="menu"
          label={t("menu")}
          aria-haspopup="dialog"
          className="xl:hidden"
          onClick={() => setMenuOpen(true)}
        />
        <Link
          href={homeHref}
          className="inline-flex items-center shrink-0 gap-2 font-display text-[17px] leading-7 font-bold whitespace-nowrap text-ink-heading xl:text-[20px]"
        >
          <Image
            src={logoSrc}
            alt=""
            width={38}
            height={52}
            preload
            className="h-10 w-auto xl:h-13"
          />
          <HomePending />
          <span className="max-[359px]:sr-only">{brandName ?? t("brandName")}</span>
        </Link>

        <CategoryMenu links={links} homeHref={homeHref} locale={locale} />

        <div className="ms-auto flex min-w-0 items-center gap-1 xl:shrink-0 xl:justify-end">
          <IconButton
            icon="search"
            label={t("search")}
            href={searchHref}
            className="max-sm:hidden xl:hidden"
          />
          <form
            role="search"
            action={searchHref}
            className="me-2 hidden h-10.5 w-32 min-w-0 2xl:w-52 items-center gap-2 rounded-pill bg-surface-sunken px-4 text-ink-muted focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-focus xl:flex"
          >
            <Icon name="search" size={18} />
            <input
              type="search"
              name="q"
              aria-label={t("search")}
              placeholder={searchPlaceholder ?? t("searchPlaceholder")}
              className="min-w-0 flex-1 bg-transparent text-label font-normal text-ink text-ellipsis outline-none placeholder:text-ink-subtle"
            />
          </form>
          {languageSwitch && <LanguageSwitch variant="compact" />}
          {themeToggle && <ThemeToggle className="max-md:hidden" />}
          <IconButton
            icon="user"
            label={t("account")}
            href={accountHref}
            className="max-md:hidden"
          />
          <IconButton
            icon="heart"
            label={t("wishlist")}
            count={wishCount}
            href={wishHref}
            className="max-md:hidden"
          />
          <IconButton icon="bag" label={t("bag")} count={cartCount} href={cartHref} />
        </div>
      </div>

      <MobileMenu
        open={menuOpen}
        onClose={closeMenu}
        logoSrc={logoSrc}
        homeHref={homeHref}
        links={links}
        shortcuts={[
          { label: t("account"), href: accountHref, icon: "user" },
          ...menuLinks,
          { label: t("wishlist"), href: wishHref, icon: "heart" },
        ]}
        languageSwitch={languageSwitch}
        themeToggle={themeToggle}
        locale={locale}
      />
    </header>
  );
}
