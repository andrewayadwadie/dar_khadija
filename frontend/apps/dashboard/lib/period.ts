import type { components } from "@dar-khadija/api-client";
import { cairoDay } from "@dar-khadija/i18n";

export type PeriodChoice = components["schemas"]["PeriodChoice"];

export const periodChoices = [
  "Today",
  "Last7",
  "Last30",
  "ThisMonth",
  "Custom",
] as const satisfies readonly PeriodChoice[];

/** Days in Cairo: "2026-12-14". */
export interface Days {
  from?: string;
  to?: string;
}

/** As the API takes it. Which days a choice means is up to the API; only Custom comes with days. */
export interface Period extends Days {
  period: PeriodChoice;
}

export type DaysProblem = "missing" | "backwards" | "future" | "tooLong";

const MAX_DAYS = 366;
const ONE_DAY = 24 * 60 * 60 * 1000;
const FIRST_DAY = "2000-01-01";

/** A day as date inputs and the API write it. */
export function readDay(text: string | null) {
  if (!text || !/^\d{4}-\d{2}-\d{2}$/.test(text) || text < FIRST_DAY) return undefined;
  const day = new Date(text);
  // The 30th of February is no day, although JavaScript makes one of it.
  const isDay = !Number.isNaN(day.getTime()) && day.toISOString().slice(0, 10) === text;
  return isDay ? text : undefined;
}

export const readDays = (params: Pick<URLSearchParams, "get">): Days => ({
  from: readDay(params.get("from")),
  to: readDay(params.get("to")),
});

/** Why these days make no period, and at which field to say so. */
export function daysProblem(
  { from, to }: Days,
  today = cairoDay(new Date()),
): { field: "from" | "to"; problem: DaysProblem } | undefined {
  if (!from) return { field: "from", problem: "missing" };
  if (!to) return { field: "to", problem: "missing" };
  if (to < from) return { field: "to", problem: "backwards" };
  if (to > today) return { field: "to", problem: "future" };
  const count = (Date.parse(to) - Date.parse(from)) / ONE_DAY + 1;
  return count > MAX_DAYS ? { field: "to", problem: "tooLong" } : undefined;
}

/** The period in the address. Anything that makes none is today. */
export function readPeriod(params: Pick<URLSearchParams, "get">, today?: string): Period {
  const period = periodChoices.find((choice) => choice === params.get("period")) ?? "Today";
  if (period !== "Custom") return { period };
  const days = readDays(params);
  return daysProblem(days, today) ? { period: "Today" } : { period, ...days };
}

/** A page of the overview or the reports about this period. */
export function periodPath(path: string, { period, from, to }: Period) {
  if (period === "Today") return path;
  const params = new URLSearchParams({ period });
  if (from && to) {
    params.set("from", from);
    params.set("to", to);
  }
  return `${path}?${params}`;
}
