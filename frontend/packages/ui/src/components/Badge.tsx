import type { ReactNode } from "react";
import { cx } from "../cx";

export interface BadgeProps {
  tone?: "neutral" | "brand" | "new" | "sale" | "hot" | "success" | "warning" | "danger";
  /** Always a word: colour alone does not say enough. */
  children?: ReactNode;
  className?: string;
}

const tones = {
  neutral: "bg-surface-sunken text-ink",
  brand: "bg-surface-brand text-ink-heading",
  new: "bg-secondary text-on-secondary",
  sale: "bg-accent-soft text-accent-text",
  hot: "bg-primary text-on-primary",
  success: "bg-success-soft text-success",
  warning: "bg-warning-soft text-warning",
  danger: "bg-danger-soft text-danger",
};

export function Badge({ tone = "neutral", children, className }: BadgeProps) {
  return (
    <span
      className={cx(
        "inline-flex h-6 items-center gap-1 rounded-pill px-2.5 text-caption font-semibold whitespace-nowrap",
        tones[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}
