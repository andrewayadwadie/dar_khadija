"use client";

import Image, { type StaticImageData } from "next/image";
import Link, { useLinkStatus } from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import logoMark from "../../brand/logo-mark-transparent.png";
import { cx } from "../cx";
import { type Locale, useLocale } from "../locale/LocaleProvider";
import { Drawer } from "./Drawer";
import { Icon, type IconProps } from "./Icon";
import { IconButton } from "./IconButton";
import { LanguageSwitch } from "./LanguageSwitch";
import { ThemeToggle } from "./ThemeToggle";

export interface NavLink {
  label: string;
  href: string;
  active?: boolean;
  sale?: boolean;
}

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

function HomePending() {
  const { pending } = useLinkStatus();
  return pending ? <span hidden data-home-pending /> : null;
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
      <div className="mx-auto flex h-15 max-w-max items-center gap-2 px-4 xl:h-(--header-height) xl:gap-6 xl:px-6">
        <IconButton
          icon="menu"
          label={t("menu")}
          aria-haspopup="dialog"
          className="xl:hidden"
          onClick={() => setMenuOpen(true)}
        />
        <Link
          href={homeHref}
          className="inline-flex items-center gap-2 font-display text-[17px] leading-7 font-bold whitespace-nowrap text-ink-heading xl:text-[20px]"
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

        <nav aria-label={t("mainNav")} className="hidden gap-5 xl:flex">
          {links.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              prefetch={false}
              aria-current={link.active ? "page" : undefined}
              className={cx(
                "relative py-2 font-medium whitespace-nowrap hover:text-accent-text",
                "aria-[current]:text-accent-text aria-[current]:after:absolute aria-[current]:after:inset-x-0 aria-[current]:after:bottom-0 aria-[current]:after:h-[3px] aria-[current]:after:rounded-pill aria-[current]:after:bg-primary",
                link.sale && "text-accent-text",
              )}
            >
              {link.href === homeHref && <HomePending />}
              {link.label}
            </Link>
          ))}
        </nav>

        <div className="ms-auto flex min-w-0 items-center gap-1 xl:flex-1 xl:justify-end">
          <IconButton
            icon="search"
            label={t("search")}
            href={searchHref}
            className="max-sm:hidden xl:hidden"
          />
          <form
            role="search"
            action={searchHref}
            className="me-2 hidden h-10.5 max-w-60 min-w-0 flex-1 items-center gap-2 rounded-pill bg-surface-sunken px-4 text-ink-muted focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-focus xl:flex"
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

      <Drawer
        open={menuOpen}
        onClose={closeMenu}
        label={t("menu")}
        side="start"
        className="max-w-80!"
      >
        <div className="flex items-center justify-between border-b border-line px-5 py-3">
          <Image src={logoSrc} alt="" width={38} height={52} className="h-13 w-auto" />
          <IconButton icon="close" label={t("close")} onClick={closeMenu} />
        </div>
        <nav aria-label={t("mainNav")} className="flex-1">
          <ul className="border-b border-line px-5 py-2">
            {links.map((link) => (
              <li key={link.href} className="border-b border-line last:border-0">
                <Link
                  href={link.href}
                  prefetch={false}
                  onClick={closeMenu}
                  aria-current={link.active ? "page" : undefined}
                  className={cx(
                    "flex items-center justify-between py-3.5 text-title-lg aria-[current]:text-accent-text",
                    link.sale && "text-accent-text",
                  )}
                >
                  {link.href === homeHref && <HomePending />}
                  {link.label}
                  <Icon name="chevron-end" size={18} />
                </Link>
              </li>
            ))}
          </ul>
          <ul className="px-5 py-2">
            {menuLinks.map((link) => (
              <li key={link.href}>
                <Link
                  href={link.href}
                  prefetch={false}
                  onClick={closeMenu}
                  className="flex items-center gap-3 py-2.5 text-label"
                >
                  <Icon name={link.icon} />
                  {link.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <div className="flex items-center justify-between border-t border-line px-5 py-4">
          {languageSwitch && <LanguageSwitch />}
          {themeToggle && <ThemeToggle />}
        </div>
      </Drawer>
    </header>
  );
}
