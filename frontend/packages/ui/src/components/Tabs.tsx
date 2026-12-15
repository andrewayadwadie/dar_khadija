"use client";

import { type KeyboardEvent, type ReactNode, useId, useRef } from "react";
import { cx } from "../cx";
import { useLocale } from "../locale/LocaleProvider";
import { useControlled } from "../use-controlled";

export interface TabsProps {
  /** Leave the content out when the tabs only filter what is below them. */
  tabs: { id: string; label: string; content?: ReactNode }[];
  value?: string;
  defaultValue?: string;
  onChange?: (id: string) => void;
}

export function Tabs({ tabs, value, defaultValue = tabs[0]?.id ?? "", onChange }: TabsProps) {
  const { dir } = useLocale();
  const prefix = useId();
  const list = useRef<HTMLDivElement>(null);
  const [selected, select] = useControlled(value, defaultValue, onChange);

  function moveWithKeys(event: KeyboardEvent) {
    const last = tabs.length - 1;
    const current = tabs.findIndex((tab) => tab.id === selected);
    const forward = dir === "rtl" ? "ArrowLeft" : "ArrowRight";
    const back = dir === "rtl" ? "ArrowRight" : "ArrowLeft";
    const targets: Record<string, number> = {
      [forward]: current === last ? 0 : current + 1,
      [back]: current <= 0 ? last : current - 1,
      Home: 0,
      End: last,
    };
    const target = targets[event.key];
    const tab = target === undefined ? undefined : tabs[target];
    if (target === undefined || !tab) return;
    event.preventDefault();
    select(tab.id);
    (list.current?.children[target] as HTMLElement | undefined)?.focus();
  }

  return (
    <div>
      <div
        ref={list}
        role="tablist"
        onKeyDown={moveWithKeys}
        className="flex gap-6 overflow-x-auto border-b border-line"
      >
        {tabs.map(({ id, label, content }) => {
          const active = id === selected;
          return (
            <button
              key={id}
              id={`${prefix}${id}-tab`}
              type="button"
              role="tab"
              aria-selected={active}
              aria-controls={content ? `${prefix}${id}-panel` : undefined}
              tabIndex={active ? 0 : -1}
              onClick={() => select(id)}
              className={cx(
                "relative h-12 flex-none text-body whitespace-nowrap -outline-offset-2!",
                active
                  ? "font-semibold text-ink-heading after:absolute after:inset-x-0 after:bottom-0 after:h-0.75 after:rounded-pill after:bg-primary"
                  : "font-medium text-ink-muted hover:text-ink",
              )}
            >
              {label}
            </button>
          );
        })}
      </div>
      {tabs.map(
        ({ id, content }) =>
          content && (
            <div
              key={id}
              id={`${prefix}${id}-panel`}
              role="tabpanel"
              aria-labelledby={`${prefix}${id}-tab`}
              tabIndex={0}
              hidden={id !== selected}
              className="py-6 text-ink-muted"
            >
              {content}
            </div>
          ),
      )}
    </div>
  );
}
