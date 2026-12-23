"use client";

import { type Ref, useId } from "react";
import { type Locale, useLocale } from "../locale/LocaleProvider";
import { FieldMessage, fieldAria } from "./Field";
import { Select } from "./Select";

export interface DateOfBirthFieldProps {
  /** As the API writes it, "2000-02-14". A part she has not chosen is empty: "2000--14". */
  value: string;
  onChange: (value: string) => void;
  error?: string;
  /** Points at the day, which takes the focus when something is wrong. */
  ref?: Ref<HTMLSelectElement>;
  locale?: Locale;
}

const OLDEST = 120;

/** Before she has chosen a year, February has its longest length. */
const daysIn = (year: string, month: string) =>
  month ? new Date(Date.UTC(Number(year || "2000"), Number(month), 0)).getUTCDate() : 31;

/** Three lists, because nobody finds the year of her birth in a calendar. */
export function DateOfBirthField({ value, onChange, error, ref, locale }: DateOfBirthFieldProps) {
  const { lang, t, num } = useLocale(locale);
  const id = useId();
  const [year = "", month = "", day = ""] = value.split("-");
  const thisYear = new Date().getFullYear();
  const months = new Intl.DateTimeFormat(`${lang}-EG`, { month: "long", timeZone: "UTC" });

  function choose(next: { year?: string; month?: string; day?: string }) {
    const chosen = { year, month, day, ...next };
    // The 31st does not stay when she then chooses February.
    if (Number(chosen.day) > daysIn(chosen.year, chosen.month)) chosen.day = "";
    onChange(`${chosen.year}-${chosen.month}-${chosen.day}`);
  }

  const option = (number: number, label = num(number, { useGrouping: false })) => ({
    value: String(number).padStart(2, "0"),
    label,
  });
  const upTo = (count: number) => Array.from({ length: count }, (_, index) => index + 1);
  const shared = {
    placeholder: "—",
    "aria-invalid": error ? true : undefined,
    className: error ? "border-danger!" : undefined,
  };

  return (
    <fieldset {...(error && { "aria-describedby": fieldAria(id, { error })["aria-describedby"] })}>
      <legend className="mb-1.5 text-label text-ink">{t("dateOfBirth")}</legend>
      <div className="grid gap-1.5">
        <div className="grid grid-cols-5 gap-2 sm:grid-cols-3">
          <div className="col-span-2 sm:col-span-1">
            <Select
              {...shared}
              ref={ref}
              label={t("day")}
              autoComplete="bday-day"
              value={day}
              options={upTo(daysIn(year, month)).map((number) => option(number))}
              onChange={(event) => choose({ day: event.target.value })}
            />
          </div>
          <div className="col-span-3 sm:col-span-1">
            <Select
              {...shared}
              label={t("month")}
              autoComplete="bday-month"
              value={month}
              options={upTo(12).map((number) =>
                option(number, months.format(Date.UTC(2000, number - 1, 1))),
              )}
              onChange={(event) => choose({ month: event.target.value })}
            />
          </div>
          <div className="col-span-5 sm:col-span-1">
            <Select
              {...shared}
              label={t("year")}
              autoComplete="bday-year"
              value={year}
              options={upTo(OLDEST + 1).map((number) => option(thisYear + 1 - number))}
              onChange={(event) => choose({ year: event.target.value })}
            />
          </div>
        </div>
        <FieldMessage id={id} error={error} />
      </div>
    </fieldset>
  );
}
