import { cx } from "./cx";

export interface ButtonLook {
  /** One primary per view. */
  variant?: "primary" | "secondary" | "outline" | "ghost" | "link";
  size?: "sm" | "md" | "lg";
  block?: boolean;
  /** Takes no presses meanwhile, but keeps the focus, which a disabled button loses. */
  loading?: boolean;
  className?: string;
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

/** How a button looks. Use Button; this is for ErrorScreen, which has to work without the rest. */
export const buttonClasses = ({
  variant = "primary",
  size = "md",
  block,
  loading,
  className,
}: ButtonLook) =>
  cx(
    "group/button items-center justify-center gap-2 rounded-pill border-[1.5px] font-sans font-semibold whitespace-nowrap no-underline",
    "transition duration-fast motion-safe:active:scale-97 disabled:cursor-not-allowed disabled:active:scale-100 aria-disabled:cursor-not-allowed aria-disabled:active:scale-100",
    loading ? "opacity-80" : "disabled:opacity-45",
    block ? "flex w-full" : "inline-flex",
    variants[variant],
    variant === "link" ? "min-h-6 text-button" : sizes[size],
    className,
  );
