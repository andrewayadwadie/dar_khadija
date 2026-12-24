"use client";

import {
  type KeyboardEvent,
  type ReactNode,
  type Ref,
  useEffect,
  useEffectEvent,
  useId,
  useRef,
  useState,
} from "react";
import { cx } from "../cx";
import { type Locale, useLocale } from "../locale/LocaleProvider";
import { Button } from "./Button";
import { Chip } from "./Chip";
import { Field, fieldAria, fieldBox, type FieldProps } from "./Field";
import { Icon } from "./Icon";
import { Skeleton } from "./Skeleton";

export interface PickerItem {
  id: number;
  label: string;
  /** A second line in the results, such as a price. */
  detail?: ReactNode;
  /** Beside the name in the results. */
  image?: ReactNode;
}

export interface SearchPickerProps<T extends PickerItem> extends FieldProps {
  label: string;
  placeholder?: string;
  /** In the order she chose them. */
  chosen: T[];
  onChange: (chosen: T[]) => void;
  /** A moment after she stops typing, without spaces around it; "" once the field is empty. */
  onSearch: (text: string) => void;
  /** What the last search found, the best first. Undefined while it is on its way. */
  results: T[] | undefined;
  failed?: boolean;
  onRetry?: () => void;
  /** The most that can be chosen. */
  max: number;
  /** Shows the chosen ones, but nothing can change. */
  disabled?: boolean;
  /** Points at the search field, which takes the focus when something is wrong. */
  ref?: Ref<HTMLInputElement>;
  locale?: Locale;
}

/** How long she can pause while typing before the search follows, in milliseconds. */
const PAUSE = 300;
/** From here on it says how many can still be chosen. */
const NEARLY_FULL = 10;
const PLACEHOLDERS = 3;

/**
 * A few of many things: a search field, what it finds, and the chosen ones as chips to remove. It does not
 * know what it searches; its owner asks for the results. The field keeps the focus (an ARIA combobox) and
 * the list stays open after a choice, so that she can take several from one search.
 */
export function SearchPicker<T extends PickerItem>({
  label,
  hint,
  error,
  placeholder,
  chosen,
  onChange,
  onSearch,
  results,
  failed = false,
  onRetry,
  max,
  disabled = false,
  ref,
  locale,
}: SearchPickerProps<T>) {
  const { t, num } = useLocale(locale);
  const id = useId();
  const listId = `${id}-list`;
  const root = useRef<HTMLDivElement>(null);
  const [text, setText] = useState("");
  /** The text of the last search. */
  const [asked, setAsked] = useState("");
  const [open, setOpen] = useState(false);
  const [activeId, setActiveId] = useState<number | null>(null);

  const typed = text.trim();
  const search = useEffectEvent((next: string) => {
    setAsked(next);
    onSearch(next);
  });
  useEffect(() => {
    if (typed === asked) return;
    const timer = setTimeout(() => search(typed), typed ? PAUSE : 0);
    return () => clearTimeout(timer);
  }, [typed, asked]);

  /** The chip that went, so that the focus moves to the one in its place. */
  const removedAt = useRef<number | null>(null);
  useEffect(() => {
    if (removedAt.current === null) return;
    const buttons = root.current?.querySelectorAll<HTMLElement>("[data-chosen] button") ?? [];
    const next = buttons[Math.min(removedAt.current, buttons.length - 1)];
    (next ?? root.current?.querySelector("input"))?.focus();
    removedAt.current = null;
  }, [chosen]);

  const isShown = open && typed !== "" && !disabled;
  const waiting = !failed && results === undefined;
  const rows = isShown && !failed ? (results ?? []) : [];
  const activeRow = rows.find((item) => item.id === activeId);
  const isChosen = (item: T) => chosen.some((each) => each.id === item.id);
  const left = Math.max(0, max - chosen.length);
  const rowId = (item: T) => `${listId}-${item.id}`;

  function toggle(item: T) {
    if (isChosen(item)) onChange(chosen.filter((each) => each.id !== item.id));
    else if (left > 0) onChange([...chosen, item]);
  }

  function onKeyDown(event: KeyboardEvent) {
    // Enter while she writes with a keyboard that suggests words belongs to that keyboard.
    if (event.nativeEvent.isComposing) return;
    if (event.key === "Enter") {
      event.preventDefault();
      if (activeRow) toggle(activeRow);
    } else if (event.key === "Escape" && isShown) {
      event.preventDefault();
      event.stopPropagation();
      setOpen(false);
      setActiveId(null);
    } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (!isShown) return setOpen(true);
      if (rows.length === 0) return;
      const at = activeRow ? rows.indexOf(activeRow) : -1;
      const step = event.key === "ArrowDown" ? 1 : -1;
      const next = at < 0 && step < 0 ? rows.length - 1 : (at + step + rows.length) % rows.length;
      const item = rows[next];
      if (!item) return;
      setActiveId(item.id);
      document.getElementById(rowId(item))?.scrollIntoView?.({ block: "nearest" });
    }
  }

  const message = failed
    ? t("searchFailed")
    : waiting
      ? t("searching")
      : rows.length === 0
        ? t("nothingFound")
        : `${t("results")}: ${num(rows.length)}`;

  return (
    <div
      ref={root}
      className="grid grid-cols-1 gap-3"
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
    >
      <Field id={id} label={label} hint={hint} error={error}>
        <div className="relative">
          <div className={fieldBox(error)}>
            <Icon name="search" />
            <input
              {...fieldAria(id, { hint, error })}
              ref={ref}
              id={id}
              type="text"
              role="combobox"
              aria-autocomplete="list"
              aria-expanded={isShown}
              aria-controls={rows.length > 0 ? listId : undefined}
              aria-activedescendant={activeRow ? rowId(activeRow) : undefined}
              autoComplete="off"
              enterKeyHint="search"
              maxLength={100}
              placeholder={placeholder}
              disabled={disabled}
              value={text}
              onChange={(event) => {
                setText(event.currentTarget.value);
                setActiveId(null);
                setOpen(true);
              }}
              onFocus={() => setOpen(true)}
              onKeyDown={onKeyDown}
              className="h-full min-w-0 flex-1 bg-transparent text-body text-ink outline-none placeholder:text-ink-subtle"
            />
          </div>
          <span role="status" className="sr-only">
            {isShown && message}
          </span>
          {isShown && (
            <div
              // The field keeps the focus, also in browsers that do not focus a pressed button.
              onMouseDown={(event) => event.preventDefault()}
              // Over a form's own sticky bar, which would hide the last results.
              className="absolute inset-x-0 top-full z-drawer mt-1.5 max-h-80 overflow-y-auto rounded-md border border-line bg-surface-raised p-1.5 shadow-lg"
            >
              {failed ? (
                <div className="flex flex-wrap items-center justify-between gap-3 p-2 text-body-sm text-ink">
                  <span aria-hidden>{message}</span>
                  {onRetry && (
                    <Button variant="outline" size="sm" onClick={onRetry}>
                      {t("retry")}
                    </Button>
                  )}
                </div>
              ) : waiting ? (
                <div aria-hidden className="grid gap-2 p-2">
                  {Array.from({ length: PLACEHOLDERS }, (_, at) => (
                    <Skeleton key={at} className="h-7" />
                  ))}
                </div>
              ) : rows.length === 0 ? (
                <p aria-hidden className="p-2 text-body-sm text-ink-muted">
                  {message}
                </p>
              ) : (
                <ul id={listId} role="listbox" aria-label={label} aria-multiselectable>
                  {rows.map((item) => {
                    const on = isChosen(item);
                    const full = !on && left === 0;
                    return (
                      <li
                        key={item.id}
                        id={rowId(item)}
                        role="option"
                        aria-selected={on}
                        aria-disabled={full || undefined}
                        onClick={() => toggle(item)}
                        className={cx(
                          "flex min-h-11 items-center gap-3 rounded-sm px-2 py-1.5 text-body text-ink",
                          full
                            ? "cursor-not-allowed opacity-45"
                            : "cursor-pointer hover:bg-surface-sunken",
                          item === activeRow &&
                            "bg-selected outline-2 -outline-offset-2 outline-focus",
                        )}
                      >
                        {item.image}
                        <span className="grid min-w-0 flex-1">
                          <span className="line-clamp-2 wrap-anywhere">{item.label}</span>
                          {item.detail && (
                            <span className="text-body-sm text-ink-muted">{item.detail}</span>
                          )}
                        </span>
                        {on && <Icon name="check" size={18} className="flex-none text-secondary" />}
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          )}
        </div>
      </Field>
      {chosen.length > 0 && (
        <div className="grid gap-2">
          <p className="text-body-sm text-ink-muted">
            <span>{`${t("chosen")}: ${num(chosen.length)}`}</span>
            {left === 0 ? (
              <span className="text-ink">{` · ${t("limitReached")}`}</span>
            ) : (
              left <= NEARLY_FULL && <span>{` · ${t("canStillChoose")}: ${num(left)}`}</span>
            )}
          </p>
          <ul
            data-chosen
            aria-label={`${label}: ${t("chosen")}`}
            className="flex max-h-48 flex-wrap gap-2 overflow-y-auto p-0.5"
          >
            {chosen.map((item, at) => (
              <li key={item.id} className="max-w-full">
                {disabled ? (
                  <Chip readOnly className="max-w-full">
                    <span className="truncate">{item.label}</span>
                  </Chip>
                ) : (
                  <Chip
                    className="max-w-full"
                    removeLabel={`${t("remove")} ${item.label}`}
                    onRemove={() => {
                      removedAt.current = at;
                      onChange(chosen.filter((each) => each.id !== item.id));
                    }}
                  >
                    <span className="truncate">{item.label}</span>
                  </Chip>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
