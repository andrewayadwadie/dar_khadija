"use client";

import { type KeyboardEvent, type ReactNode, type Ref, useId } from "react";
import { cx } from "../cx";
import { type Locale, useLocale } from "../locale/LocaleProvider";
import { AlertPanel } from "./Alert";

export interface ChoiceCardProps {
  /** The same for every card of one choice. The cards stand in an element with the role `radiogroup`. */
  name: string;
  value: string;
  checked: boolean;
  onChoose: () => void;
  label: ReactNode;
  /** Beside the label, such as a Badge. */
  badge?: ReactNode;
  /** What she needs to know to choose. No buttons or links: the whole card is one target. */
  children?: ReactNode;
  /** It cannot be chosen, and this says why. */
  offBecause?: ReactNode;
  ref?: Ref<HTMLInputElement>;
  locale?: Locale;
  className?: string;
}

/** One of several choices that need more than a word, such as an address: a radio button drawn as a card. */
export function ChoiceCard({
  name,
  value,
  checked,
  onChoose,
  label,
  badge,
  children,
  offBecause,
  ref,
  locale,
  className,
}: ChoiceCardProps) {
  const { dir } = useLocale(locale);
  const id = useId();
  const isOff = Boolean(offBecause);

  /** Browsers disagree on what the side arrows do from right to left. Here they follow the eye. */
  function move(event: KeyboardEvent<HTMLInputElement>) {
    const forward = dir === "rtl" ? "ArrowLeft" : "ArrowRight";
    const back = dir === "rtl" ? "ArrowRight" : "ArrowLeft";
    const step = { [forward]: 1, ArrowDown: 1, [back]: -1, ArrowUp: -1 }[event.key];
    const group = event.currentTarget.closest("[role=radiogroup]");
    if (!step || !group) return;
    event.preventDefault();
    const cards = [...group.querySelectorAll<HTMLInputElement>("input[type=radio]:enabled")].filter(
      (radio) => radio.name === name,
    );
    const next = cards.at((cards.indexOf(event.currentTarget) + step) % cards.length);
    next?.focus();
    next?.click();
  }

  return (
    <label
      className={cx(
        "relative flex gap-3 rounded-md border-[1.5px] p-4 text-body text-ink transition-colors md:p-5",
        "has-focus-visible:outline-2 has-focus-visible:outline-offset-1 has-focus-visible:outline-focus",
        checked
          ? "cursor-pointer border-secondary bg-surface-brand"
          : isOff
            ? "cursor-not-allowed border-line bg-surface-raised"
            : "cursor-pointer border-line-strong bg-surface-raised shadow-xs",
        className,
      )}
    >
      <input
        ref={ref}
        type="radio"
        name={name}
        value={value}
        checked={checked}
        disabled={isOff}
        onChange={onChoose}
        onKeyDown={move}
        aria-labelledby={`${id}-label`}
        aria-describedby={cx(Boolean(children) && `${id}-about`, isOff && `${id}-off`) || undefined}
        className={cx(
          "mt-0.5 size-5.5 flex-none appearance-none rounded-full border-[1.5px] border-line-strong bg-surface-raised outline-none",
          "checked:border-[7px] checked:border-secondary disabled:opacity-45",
          isOff ? "cursor-not-allowed" : "cursor-pointer",
        )}
      />
      <span className="grid min-w-0 flex-1 gap-2">
        <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span id={`${id}-label`} className="min-w-0 font-semibold wrap-anywhere">
            {label}
          </span>
          {badge}
        </span>
        {children && (
          <span id={`${id}-about`} className="grid gap-1 wrap-anywhere">
            {children}
          </span>
        )}
        {isOff && (
          <span id={`${id}-off`}>
            <AlertPanel tone="warning">{offBecause}</AlertPanel>
          </span>
        )}
      </span>
    </label>
  );
}
