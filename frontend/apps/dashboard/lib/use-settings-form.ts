"use client";

import { ApiError } from "@dar-khadija/api-client";
import { useTranslations } from "next-intl";
import { type BaseSyntheticEvent, useEffect, useEffectEvent, useRef, useState } from "react";
import {
  type DefaultValues,
  type FieldErrors,
  type FieldValues,
  type Path,
  type Resolver,
  useForm,
} from "react-hook-form";
import { errorCode } from "./use-error-text";

interface Options<Values extends FieldValues, Saved> {
  /** What the server has. A newer copy replaces the form only while she has changed nothing. */
  saved: Saved;
  versionOf: (saved: Saved) => number;
  toValues: (saved: Saved) => Values;
  resolver: Resolver<Values>;
  /** Saves under the version that was open and answers with what is saved now. */
  save: (values: Values, version: number) => Promise<Saved>;
  /** Asks the server again, after someone else has saved. */
  loadLatest: () => Promise<Saved>;
  /** Puts what she changed since `base` on top of `latest`. */
  merge: (base: Values, mine: Values, latest: Values) => Values;
  onSaved: (saved: Saved) => void;
}

/**
 * The form of one settings tab, saved as a whole. It warns before unsaved changes are lost, and when
 * someone else has saved the same tab it keeps what she typed until she chooses what to do.
 */
export function useSettingsForm<Values extends FieldValues, Saved>({
  saved,
  versionOf,
  toValues,
  resolver,
  save,
  loadLatest,
  merge,
  onSaved,
}: Options<Values, Saved>) {
  const t = useTranslations("dashboard.store");
  const [base, setBase] = useState(saved);
  const [conflict, setConflict] = useState<Saved | null>(null);
  const [error, setError] = useState<unknown>(null);
  /** The version whose values are in the form. */
  const shown = useRef(versionOf(saved));
  const form = useForm<Values>({
    resolver,
    defaultValues: toValues(saved) as DefaultValues<Values>,
  });
  // Read while drawing: react-hook-form only follows what is used.
  const { isDirty, isSubmitting, errors } = form.formState;

  function adopt(next: Saved) {
    shown.current = versionOf(next);
    setBase(next);
    setConflict(null);
    setError(null);
    form.reset(toValues(next));
  }

  // A newer copy has arrived and nothing is typed: start again from that one.
  if (!isDirty && !isSubmitting && versionOf(saved) > versionOf(base)) setBase(saved);
  const showBase = useEffectEvent(() => {
    if (shown.current === versionOf(base)) return;
    shown.current = versionOf(base);
    form.reset(toValues(base));
  });
  useEffect(() => showBase(), [base]);

  useUnsavedWarning(isDirty, t("leave"));

  async function send(values: Values) {
    setError(null);
    try {
      const next = await save(values, versionOf(base));
      adopt(next);
      onSaved(next);
    } catch (failure) {
      if (errorCode(failure) === "CONCURRENCY_CONFLICT") {
        try {
          setConflict(await loadLatest());
        } catch (lost) {
          setError(lost);
        }
        return;
      }
      const fields = Object.keys((failure instanceof ApiError && failure.errors) || {});
      for (const field of fields) {
        form.setError(formPath(field) as Path<Values>, { type: "server", message: t("invalid") });
      }
      if (fields.length === 0) setError(failure);
    }
  }

  return {
    form,
    submit: (event: BaseSyntheticEvent) => void form.handleSubmit(send)(event),
    isDirty,
    isSaving: isSubmitting,
    /** A failure that belongs to no field. */
    error,
    errorCount: countErrors(errors),
    /** What someone else saved in the meantime. Nothing can be saved until it is settled. */
    conflict,
    /** What was saved when she started. */
    base,
    discard: () => adopt(conflict ?? base),
    takeLatest: () => conflict && adopt(conflict),
    /** Her changes on top of the newest copy, not saved yet. */
    applyMine() {
      if (!conflict) return;
      const merged = merge(toValues(base), form.getValues(), toValues(conflict));
      adopt(conflict);
      form.reset(merged, { keepDefaultValues: true });
    },
  };
}

/** The API says "phones[1].number", the form "phones.1.number". */
const formPath = (field: string) => field.replace(/\[(\d+)\]/g, ".$1");

function countErrors(errors: FieldErrors | unknown): number {
  if (!errors || typeof errors !== "object") return 0;
  if ("type" in errors && typeof errors.type === "string") return 1;
  return Object.entries(errors).reduce(
    (sum, [key, value]) => (key === "ref" ? sum : sum + countErrors(value)),
    0,
  );
}

/** Asks first when she closes the page or follows a link with changes that are not saved. */
function useUnsavedWarning(unsaved: boolean, question: string) {
  useEffect(() => {
    if (!unsaved) return;

    const onClose = (event: BeforeUnloadEvent) => event.preventDefault();
    const onClick = (event: MouseEvent) => {
      const link = event.target instanceof Element && event.target.closest("a[href]");
      const opensHere =
        link instanceof HTMLAnchorElement &&
        link.target !== "_blank" &&
        !link.getAttribute("href")?.startsWith("#") &&
        !(event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0);
      if (opensHere && !window.confirm(question)) {
        event.preventDefault();
        event.stopPropagation();
      } else if (opensHere) {
        // She has answered: a link that loads a whole page must not ask again.
        window.removeEventListener("beforeunload", onClose);
      }
    };

    window.addEventListener("beforeunload", onClose);
    // Before Next.js, which would otherwise already have changed the page.
    document.addEventListener("click", onClick, { capture: true });
    return () => {
      window.removeEventListener("beforeunload", onClose);
      document.removeEventListener("click", onClick, { capture: true });
    };
  }, [unsaved, question]);
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** Field by field: hers where she changed it, otherwise the newest. */
export function mergeFields<T extends object>(base: T, mine: T, latest: T): T {
  const merged = { ...latest };
  for (const key of Object.keys(mine) as (keyof T)[]) {
    if (!same(mine[key], base[key])) merged[key] = mine[key];
  }
  return merged;
}

/**
 * Row by row. What either of them added stays, what either of them deleted goes, unless she changed the
 * row that the other one deleted: then it comes back as a new one. Her order wins if she moved something.
 */
export function mergeRows<T extends { id: number }>(
  base: T[],
  mine: T[],
  latest: T[],
  newId: () => number,
): T[] {
  const find = (rows: T[], id: number) => rows.find((row) => row.id === id);
  const isKnown = (row: T) => find(base, row.id) !== undefined;

  const kept = latest
    .filter((row) => !isKnown(row) || find(mine, row.id))
    .map((row) => {
      const [before, hers] = [find(base, row.id), find(mine, row.id)];
      return before && hers ? mergeFields(before, hers, row) : row;
    });
  const hers = mine.flatMap((row) => {
    const before = find(base, row.id);
    if (!before) return [row];
    if (find(latest, row.id) || same(before, row)) return [];
    return [{ ...row, id: newId() }];
  });
  const merged = [...kept, ...hers];

  const order = (rows: T[], others: T[]) =>
    rows.filter(({ id }) => find(others, id)).map(({ id }) => id);
  if (same(order(mine, base), order(base, mine))) return merged;
  const place = ({ id }: T) => {
    const index = mine.findIndex((row) => row.id === id);
    return index < 0 ? mine.length : index;
  };
  return merged.sort((a, b) => place(a) - place(b));
}
