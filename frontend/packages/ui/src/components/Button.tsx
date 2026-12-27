import Link from "next/link";
import type { ButtonHTMLAttributes, MouseEvent, MouseEventHandler, ReactNode } from "react";
import { type ButtonLook, buttonClasses } from "../button-classes";
import { cx } from "../cx";
import { Icon, type IconProps } from "./Icon";

export interface ButtonProps
  extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, "children">, ButtonLook {
  iconStart?: IconProps["name"];
  iconEnd?: IconProps["name"];
  /** Makes it a link that looks like a button. `onClick` and `loading` still apply. */
  href?: string;
  /** With `href`: opens another site and keeps this page, with what she typed on it. */
  newTab?: boolean;
  prefetch?: boolean;
  children?: ReactNode;
}

/** Arrows move a little in the reading direction. */
const nudge =
  "transition-[translate] duration-fast motion-safe:group-hover/button:translate-x-1 motion-safe:rtl:group-hover/button:-translate-x-1";

/** Also stops the form from being sent again, with the button or with Enter in a field. */
const ignore = (event: MouseEvent) => event.preventDefault();

export function Button({
  variant,
  size,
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
  const classes = buttonClasses({ variant, size, block, loading, className });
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
