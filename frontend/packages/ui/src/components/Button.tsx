import Link from "next/link";
import type { ButtonHTMLAttributes, MouseEvent, MouseEventHandler, ReactNode } from "react";
import { cx } from "../cx";
import { Icon, type IconProps } from "./Icon";

export interface ButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, "children"> {
  /** One primary per view. */
  variant?: "primary" | "secondary" | "outline" | "ghost" | "link";
  size?: "sm" | "md" | "lg";
  block?: boolean;
  /** Takes no presses meanwhile, but keeps the focus, which a disabled button loses. */
  loading?: boolean;
  iconStart?: IconProps["name"];
  iconEnd?: IconProps["name"];
  /** Makes it a link that looks like a button. `onClick` and `loading` still apply. */
  href?: string;
  /** With `href`: opens another site and keeps this page, with what she typed on it. */
  newTab?: boolean;
  prefetch?: boolean;
  children?: ReactNode;
}

const variants = {
  primary:
    "border-transparent bg-primary text-on-primary enabled:hover:bg-primary-hover enabled:hover:shadow-pink [a&]:hover:bg-primary-hover [a&]:hover:shadow-pink",
  secondary:
    "border-transparent bg-secondary text-on-secondary enabled:hover:bg-secondary-hover [a&]:hover:bg-secondary-hover",
  outline:
    "border-line-strong text-ink enabled:hover:bg-surface-sunken [a&]:hover:bg-surface-sunken",
  ghost: "border-transparent text-ink enabled:hover:bg-surface-sunken [a&]:hover:bg-surface-sunken",
  link: "border-transparent text-accent-text underline underline-offset-4",
};

const sizes = {
  sm: "h-9 px-4 text-body-sm",
  md: "h-11.5 px-5 text-button",
  lg: "h-13.5 px-8 text-title",
};

/** Arrows move a little in the reading direction. */
const nudge =
  "transition-[translate] duration-fast motion-safe:group-hover/button:translate-x-1 motion-safe:rtl:group-hover/button:-translate-x-1";

/** Also stops the form from being sent again, with the button or with Enter in a field. */
const ignore = (event: MouseEvent) => event.preventDefault();

export function Button({
  variant = "primary",
  size = "md",
  block,
  loading,
  iconStart,
  iconEnd,
  href,
  newTab,
  prefetch,
  className,
  disabled,
  onClick,
  type = "button",
  children,
  ...rest
}: ButtonProps) {
  const iconSize = size === "sm" ? 16 : 20;
  const classes = cx(
    "group/button items-center justify-center gap-2 rounded-pill border-[1.5px] font-sans font-semibold whitespace-nowrap no-underline",
    "transition duration-fast motion-safe:active:scale-97 disabled:cursor-not-allowed disabled:active:scale-100 aria-disabled:cursor-not-allowed aria-disabled:active:scale-100",
    loading ? "opacity-80" : "disabled:opacity-45",
    block ? "flex w-full" : "inline-flex",
    variants[variant],
    variant === "link" ? "min-h-6 text-button" : sizes[size],
    className,
  );
  const content = (
    <>
      {loading && (
        <span
          aria-hidden
          className="size-4 rounded-full motion-safe:animate-[spin_0.8s_linear_infinite] motion-reduce:animate-[pulse_1.6s_ease-in-out_infinite] border-2 border-current border-e-transparent"
        />
      )}
      {iconStart && <Icon name={iconStart} size={iconSize} />}
      <span>{children}</span>
      {iconEnd && (
        <Icon name={iconEnd} size={iconSize} className={cx(iconEnd === "arrow-end" && nudge)} />
      )}
    </>
  );

  if (href) {
    return (
      <Link
        href={href}
        prefetch={prefetch}
        target={newTab ? "_blank" : undefined}
        rel={newTab ? "noopener noreferrer" : undefined}
        onClick={(loading ? ignore : onClick) as MouseEventHandler<HTMLAnchorElement> | undefined}
        aria-label={rest["aria-label"]}
        aria-disabled={loading || undefined}
        aria-busy={loading || undefined}
        className={classes}
      >
        {content}
      </Link>
    );
  }
  return (
    <button
      {...rest}
      type={type}
      disabled={disabled}
      aria-disabled={loading || undefined}
      onClick={loading ? ignore : onClick}
      aria-busy={loading || undefined}
      className={classes}
    >
      {content}
    </button>
  );
}
