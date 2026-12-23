"use client";

import type { ReactNode } from "react";
import { cx } from "../cx";
import { type Locale, useLocale } from "../locale/LocaleProvider";
import { Icon } from "./Icon";

export interface TimelineStep {
  id: string;
  label: ReactNode;
  /** When it happened. A step without it is still to come. */
  time?: ReactNode;
}

export interface TimelineProps {
  /** Names the list for screen readers. */
  label: string;
  /** The steps that happened, then the ones to come. */
  steps: TimelineStep[];
  /** It came to an end before its last step, such as a cancelled order: that end has a cross and not a check. */
  stopped?: boolean;
  locale?: Locale;
}

const marks = {
  done: "bg-secondary text-on-secondary",
  stopped: "border-[1.5px] border-line-strong bg-surface-sunken text-ink",
  next: "border-[1.5px] border-line-strong bg-surface-raised",
};

/** How far something has come, step by step, such as an order on its way to her. */
export function Timeline({ label, steps, stopped = false, locale }: TimelineProps) {
  const { t } = useLocale(locale);
  const current = steps.findLastIndex((step) => step.time !== undefined);

  return (
    <ol aria-label={label} className="grid">
      {steps.map((step, index) => {
        const isCurrent = index === current;
        const isNext = index > current;
        const mark = isNext ? "next" : isCurrent && stopped ? "stopped" : "done";
        return (
          <li
            key={step.id}
            aria-current={isCurrent ? "step" : undefined}
            className="grid grid-cols-[1.5rem_minmax(0,1fr)] gap-x-4"
          >
            <span
              aria-hidden="true"
              className="grid grid-rows-[1.5rem_minmax(0,1fr)] justify-items-center"
            >
              <span
                data-mark={mark}
                className={cx("grid size-6 place-items-center rounded-full", marks[mark])}
              >
                {!isNext && <Icon name={mark === "stopped" ? "close" : "check"} size={14} />}
              </span>
              {index < steps.length - 1 && (
                <span
                  className={cx(
                    "w-0.5 rounded-full",
                    index < current ? "bg-secondary" : "bg-line-strong",
                  )}
                />
              )}
            </span>
            <span className={cx("grid content-start gap-0.5", index < steps.length - 1 && "pb-6")}>
              <span
                className={cx(
                  isCurrent
                    ? "font-semibold text-ink-heading"
                    : isNext
                      ? "text-ink-muted"
                      : "text-ink",
                )}
              >
                {step.label}
              </span>
              {isNext ? (
                <span className="sr-only">{t("notYet")}</span>
              ) : (
                <span className="text-body-sm text-ink-muted">{step.time}</span>
              )}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
