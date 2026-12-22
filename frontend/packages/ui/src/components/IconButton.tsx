"use client";

import Link from "next/link";
import type { ButtonHTMLAttributes, MouseEventHandler } from "react";
import { cx } from "../cx";
import { type Locale, useLocale } from "../locale/LocaleProvider";
import { Icon, type IconProps } from "./Icon";

export interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  icon: IconProps["name"];
  label: string;
  /** "quiet" is for actions that repeat, such as those of a table row. */
  variant?: "ghost" | "outline" | "quiet" | "soft";
  size?: "sm" | "md";
  count?: number;
  /** For on/off buttons such as the wishlist heart. */
  active?: boolean;
  /** Makes it a link that looks like a button. */
  href?: string;
  /** With `href`: runs before the link is followed, and may stop it. */
  onLinkClick?: MouseEventHandler<HTMLAnchorElement>;
  locale?: Locale;
}

const variants = {
  ghost: "border-transparent hover:bg-surface-sunken",
  outline: "border-line-strong hover:bg-surface-sunken",
  quiet: "border-line hover:bg-surface-sunken",
  soft: "border-transparent shadow-sm",
};

const MAX_COUNT = 99;

export function IconButton({
  icon,
  label,
  variant = "ghost",
  size = "md",
  count = 0,
  active,
  href,
  onLinkClick,
  locale,
  className,
  type = "button",
  ...rest
}: IconButtonProps) {
  const { num } = useLocale(locale);
  const shown = count > MAX_COUNT ? `${num(MAX_COUNT)}+` : num(count);
  const name = count > 0 ? `${label} ${shown}` : label;
  const classes = cx(
    "relative inline-grid flex-none place-items-center rounded-pill border-[1.5px] transition duration-fast",
    size === "sm" ? "size-9" : "size-11",
    variants[variant],
    active ? "text-accent-text" : variant === "quiet" ? "text-ink-muted" : "text-ink",
    variant === "soft" && (active ? "bg-accent-soft" : "bg-surface-raised"),
    className,
  );
  const content = (
    <>
      <Icon
        name={icon}
        size={size === "sm" ? 18 : variant === "quiet" ? 20 : 22}
        filled={active && icon === "heart"}
      />
      {count > 0 && (
        <span
          aria-hidden
          data-icon-count
          className="absolute end-0 top-0.5 h-4.5 min-w-4.5 rounded-pill bg-primary px-1 text-center text-[11px] leading-4.5 font-bold text-on-primary"
        >
          {shown}
        </span>
      )}
    </>
  );

  if (href) {
    return (
      <Link
        href={href}
        prefetch={false}
        onClick={onLinkClick}
        aria-label={name}
        title={label}
        className={classes}
      >
        {content}
      </Link>
    );
  }
  return (
    <button
      title={label}
      {...rest}
      type={type}
      aria-label={name}
      aria-pressed={active}
      className={classes}
    >
      {content}
    </button>
  );
}
