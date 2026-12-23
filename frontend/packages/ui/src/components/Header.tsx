"use client";

import Image, { type StaticImageData } from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { type MouseEvent, useEffect, useMemo, useState } from "react";
import logoMark from "../../brand/logo-mark-transparent.png";
import { cx } from "../cx";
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
  /** In place of "My account", for a shopper who is not signed in. */
  accountLabel?: string;
  wishHref: string;
  cartHref: string;
  cartCount?: number;
  wishCount?: number;
  searchPlaceholder?: string;
  /**
   * Opens the search overlay in place of the search page. `field` is the header's own field when she used
   * it, with what she typed so far. Without it, and before the page's code runs, search is a link and a form.
   */
  onSearch?: (field?: HTMLInputElement) => void;
  /** Opens the bag's drawer in place of its page. Without it, and before the page's code runs, it is a link. */
  onCart?: () => void;
  /** Opens the account's page or the sign-in in place of the link, which cannot know the page's query. */
  onAccount?: () => void;
  languageSwitch?: boolean;
  themeToggle?: boolean;
  locale?: Locale;
}

const emptyNav: NavLink[] = [];

function useHeaderScroll() {
  const [scroll, setScroll] = useState<"top" | "compact" | "hidden">("top");
  useEffect(() => {
    let last = 0;
    function update() {
      const y = Math.max(0, window.scrollY);
      if (y <= 8) {
        last = y;
        setScroll("top");
      } else if (y < last - 6 || y > last + 6) {
        setScroll(y > last && y > 72 ? "hidden" : "compact");
        last = y;
      }
    }
    update();
    window.addEventListener("scroll", update, { passive: true });
    return () => window.removeEventListener("scroll", update);
  }, []);
  return scroll;
}

export function Header({
  logoSrc = logoMark,
  brandName,
  homeHref,
  nav = emptyNav,
  menuLinks = [],
  searchHref,
  accountHref,
  accountLabel,
  wishHref,
  cartHref,
  cartCount,
  wishCount,
  searchPlaceholder,
  onSearch,
  onCart,
  onAccount,
  languageSwitch = true,
  themeToggle = true,
  locale,
}: HeaderProps) {
  const { t, num } = useLocale(locale);
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);
  const closeMenu = () => setMenuOpen(false);
  const [desktopOpen, setDesktopOpen] = useState(false);
  const scroll = useHeaderScroll();
  const shown = scroll === "hidden" && (menuOpen || desktopOpen) ? "compact" : scroll;
  const links = useMemo(
    () => nav.map((link) => ({ ...link, active: link.active ?? link.href === pathname })),
    [nav, pathname],
  );

  /** Opens something here instead of following the link. A press for a new tab or window stays with the browser. */
  const instead = (open?: () => void) => (event: MouseEvent) => {
    if (!open || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    open();
  };
  const openSearch = instead(onSearch && (() => onSearch()));

  return (
    <header data-scroll={shown} className="group/header sticky top-0 z-sticky">
      <div
        className={cx(
          "border-b border-line bg-surface-raised motion-safe:transition-transform motion-safe:duration-base",
          shown === "hidden" &&
            "-translate-y-full focus-within:translate-y-0 group-has-[[data-cart-confirmation]]/header:translate-y-0",
          shown === "compact" && "-translate-y-2",
        )}
      >
        <div
          className={cx(
            "relative mx-auto flex h-15 max-w-max items-center gap-2 px-4 xl:h-(--header-height) xl:gap-6 xl:px-6 motion-safe:transition-transform motion-safe:duration-base",
            shown === "compact" && "translate-y-1",
          )}
        >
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

          <CategoryMenu
            links={links}
            homeHref={homeHref}
            locale={locale}
            onOpenChange={setDesktopOpen}
          />

          <div className="ms-auto flex min-w-0 items-center gap-1 xl:shrink-0 xl:justify-end">
            <IconButton
              icon="search"
              label={t("search")}
              href={searchHref}
              onLinkClick={openSearch}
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
                autoComplete="off"
                // Not on focus: closing the overlay gives the focus back to this field.
                onClick={(event) => onSearch?.(event.currentTarget)}
                onInput={(event) => onSearch?.(event.currentTarget)}
                className="min-w-0 flex-1 bg-transparent text-label font-normal text-ink text-ellipsis outline-none placeholder:text-ink-subtle"
              />
            </form>
            {languageSwitch && <LanguageSwitch variant="compact" />}
            {themeToggle && <ThemeToggle className="max-md:hidden" />}
            <IconButton
              icon="user"
              label={accountLabel ?? t("account")}
              href={accountHref}
              onLinkClick={instead(onAccount)}
              className="max-md:hidden"
            />
            <IconButton
              icon="heart"
              label={t("wishlist")}
              count={wishCount}
              href={wishHref}
              className="max-md:hidden"
            />
            <span data-cart-target className="inline-flex">
              <IconButton
                icon="bag"
                label={t("bag")}
                count={cartCount}
                href={cartHref}
                onLinkClick={instead(onCart)}
              />
            </span>
          </div>
        </div>
      </div>

      <MobileMenu
        open={menuOpen}
        onClose={closeMenu}
        logoSrc={logoSrc}
        homeHref={homeHref}
        links={links}
        shortcuts={[
          { label: t("search"), href: searchHref, icon: "search", onClick: openSearch },
          {
            label: accountLabel ?? t("account"),
            href: accountHref,
            icon: "user",
            onClick: instead(onAccount),
          },
          ...menuLinks,
          {
            label: wishCount ? `${t("wishlist")} ${num(wishCount)}` : t("wishlist"),
            href: wishHref,
            icon: "heart",
          },
        ]}
        languageSwitch={languageSwitch}
        themeToggle={themeToggle}
        locale={locale}
      />
    </header>
  );
}
