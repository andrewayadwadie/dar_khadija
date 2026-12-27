"use client";

import { Button, cx, TextField } from "@dar-khadija/ui";
import { useTranslations } from "next-intl";
import { type SubmitEvent, useState } from "react";
import { type Days, type DaysProblem, readDays } from "@/lib/period";

export interface DateRangeProps {
  /** Read out as the name of the form. */
  label: string;
  /** What the fields start with. Give the form a key made of them to start again with others. */
  days: Days;
  /** What is wrong with the days she chose, and at which field. */
  check: (days: Days) => { field: "from" | "to"; problem: DaysProblem } | undefined;
  /** Gets only days that passed the check. */
  onApply: (days: Days) => void;
  className?: string;
}

/** Two days to choose, both included. Nothing changes until she presses the button. */
export function DateRange({ label, days, check, onApply, className }: DateRangeProps) {
  const t = useTranslations("dashboard.period");
  const [wrong, setWrong] = useState<ReturnType<typeof check>>();

  function apply(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const chosen = readDays({ get: (name) => fields.get(name) as string | null });
    const found = check(chosen);
    setWrong(found);
    if (!found) onApply(chosen);
  }

  const errorOf = (field: "from" | "to") => (wrong?.field === field ? t(wrong.problem) : undefined);

  return (
    <form
      aria-label={label}
      onSubmit={apply}
      className={cx(
        "grid items-start gap-4 rounded-lg bg-surface-sunken p-5 sm:grid-cols-[13rem_13rem_auto] sm:justify-start lg:p-6",
        className,
      )}
    >
      <TextField
        name="from"
        type="date"
        label={t("from")}
        defaultValue={days.from}
        error={errorOf("from")}
      />
      <TextField
        name="to"
        type="date"
        label={t("to")}
        defaultValue={days.to}
        error={errorOf("to")}
      />
      {/* In line with the fields, below their labels. */}
      <Button type="submit" variant="secondary" className="sm:mt-7">
        {t("apply")}
      </Button>
    </form>
  );
}
