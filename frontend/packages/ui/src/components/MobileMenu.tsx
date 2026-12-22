"use client";

import Image, { type StaticImageData } from "next/image";
import Link from "next/link";
import { type MouseEvent, useId, useState } from "react";
import { cx } from "../cx";
import { type Locale, useLocale } from "../locale/LocaleProvider";
import { Drawer } from "./Drawer";
import { MenuLink, type NavLink } from "./header-links";
import { Icon, type IconProps } from "./Icon";
import { IconButton } from "./IconButton";
import { LanguageSwitch } from "./LanguageSwitch";
import { ThemeToggle } from "./ThemeToggle";

interface MobileMenuProps {
  open: boolean;
  onClose: () => void;
  logoSrc: string | StaticImageData;
  homeHref: string;
  links: NavLink[];
  shortcuts: (NavLink & {
    icon: IconProps["name"];
    /** Runs once the menu closes, and may stop the link. */
    onClick?: (event: MouseEvent) => void;
  })[];
  languageSwitch: boolean;
  themeToggle: boolean;
  locale?: Locale;
}

export function MobileMenu({
  open,
  onClose,
  logoSrc,
  homeHref,
  links,
  shortcuts,
  languageSwitch,
  themeToggle,
  locale,
}: MobileMenuProps) {
  const { t } = useLocale(locale);
  const id = useId();
  const [expanded, setExpanded] = useState<string>();
  const close = () => {
    setExpanded(undefined);
    onClose();
  };
  return (
    <Drawer open={open} onClose={close} label={t("menu")} side="start" className="max-w-80!">
      <div className="flex items-center justify-between border-b border-line px-5 py-3">
        <Link href={homeHref} aria-label={t("brandName")} onClick={close}>
          <Image src={logoSrc} alt="" width={38} height={52} className="h-13 w-auto" />
        </Link>
        <IconButton icon="close" label={t("close")} onClick={close} />
      </div>
      <nav aria-label={t("mainNav")} className="flex-1">
        <ul className="border-b border-line px-5 py-2">
          {links.map((link, index) => {
            const shown = expanded === link.href;
            const submenu = `${id}-children-${index}`;
            return (
              <li key={link.href} className="border-b border-line last:border-0">
                <div className="flex items-center gap-2">
                  <MenuLink
                    link={link}
                    homeHref={homeHref}
                    onClick={close}
                    className="min-w-0 flex-1 py-3.5 text-title-lg wrap-anywhere aria-[current]:text-accent-text"
                  />
                  {link.children?.length ? (
                    <IconButton
                      icon="chevron-down"
                      label={`${t("subcategories")} ${link.label}`}
                      aria-controls={submenu}
                      aria-expanded={shown}
                      className={cx(
                        "transition-transform motion-reduce:transition-none",
                        shown && "rotate-180",
                      )}
                      onClick={() => setExpanded(shown ? undefined : link.href)}
                    />
                  ) : (
                    <Icon name="chevron-end" size={18} />
                  )}
                </div>
                {!!link.children?.length && (
                  <ul
                    id={submenu}
                    hidden={!shown}
                    className="mb-2 rounded-md bg-surface-sunken px-3"
                  >
                    {link.children.map((child) => (
                      <li key={child.href}>
                        <MenuLink
                          link={child}
                          homeHref={homeHref}
                          onClick={close}
                          className="flex min-h-11 items-center text-label wrap-anywhere hover:text-accent-text"
                        />
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            );
          })}
        </ul>
        <ul className="px-5 py-2">
          {shortcuts.map((link) => (
            <li key={link.label}>
              <Link
                href={link.href}
                prefetch={false}
                onClick={(event) => {
                  close();
                  link.onClick?.(event);
                }}
                className="flex min-h-11 items-center gap-3 text-label hover:text-accent-text"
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
  );
}
