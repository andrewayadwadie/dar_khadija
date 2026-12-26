"use client";

import type { ReactNode } from "react";
import { cx } from "../cx";
import { type Locale, useLocale } from "../locale/LocaleProvider";
import { Icon } from "./Icon";

export interface AlertProps {
  tone?: "info" | "success" | "warning" | "danger";
  title?: ReactNode;
  children?: ReactNode;
  action?: ReactNode;
  onClose?: () => void;
  closeLabel?: string;
  locale?: Locale;
  className?: string;
}

const tones = {
  info: "bg-surface-brand text-ink",
  success: "bg-success-soft text-success",
  warning: "bg-warning-soft text-warning",
  danger: "bg-danger-soft text-danger",
};
const icons = { info: "info", success: "check", warning: "alert", danger: "alert" } as const;

/** Errors interrupt the screen reader, everything else waits its turn. */
export function Alert(props: AlertProps) {
  return <AlertPanel {...props} role={props.tone === "danger" ? "alert" : "status"} />;
}

/** The look alone, for places that announce the message themselves. */
export function AlertPanel({
  tone = "info",
  title,
  children,
  action,
  onClose,
  closeLabel,
  locale,
  className,
  role,
}: AlertProps & { role?: "alert" | "status" }) {
  const { t } = useLocale(locale);

  return (
    <div
      role={role}
      className={cx(
        "flex flex-wrap items-start gap-3 rounded-sm px-5 py-4 text-label leading-5.5 font-normal",
        tones[tone],
        className,
      )}
    >
      <Icon name={icons[tone]} className="mt-px" />
      {/* Where less than this is left for the words, the action goes below them. */}
      <div className="min-w-0 grow basis-40">
        {title && <strong className="block font-semibold">{title}</strong>}
        {children}
      </div>
      {action}
      {onClose && (
        <button
          type="button"
          onClick={onClose}
          aria-label={closeLabel ?? t("close")}
          className="-m-0.5 grid size-6 flex-none place-items-center rounded-xs"
        >
          <Icon name="close" size={18} />
        </button>
      )}
    </div>
  );
}
