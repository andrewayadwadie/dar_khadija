/** The store's clock. Egypt moves to summer time and back, so the offset is looked up, never fixed. */
const zone = "Africa/Cairo";

const parts = new Intl.DateTimeFormat("en-CA", {
  timeZone: zone,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

/** A moment as Cairo's wall clock shows it, in the form of a datetime-local field: 2026-12-18T00:00. */
export function toCairoInput(moment: string | Date | null | undefined): string {
  if (!moment) return "";
  const read = Object.fromEntries(
    parts.formatToParts(new Date(moment)).map(({ type, value }) => [type, value]),
  );
  return `${read.year}-${read.month}-${read.day}T${read.hour}:${read.minute}`;
}

/** What a datetime-local field means in Cairo, as a UTC moment. Null for an empty field. */
export function fromCairoInput(value: string): string | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(value);
  if (!match) return null;
  const [year, month, day, hour, minute] = match.slice(1).map(Number) as [
    number,
    number,
    number,
    number,
    number,
  ];
  const wall = Date.UTC(year, month - 1, day, hour, minute);
  // Guess with the offset at that wall time, then correct once with the offset at the guess itself.
  let utc = wall - offsetAt(wall);
  utc = wall - offsetAt(utc);
  return new Date(utc).toISOString();
}

/** How far Cairo's clock is ahead of UTC at a moment, in milliseconds. */
function offsetAt(utc: number): number {
  const [date, time] = toCairoInput(new Date(utc)).split("T") as [string, string];
  const [year, month, day] = date.split("-").map(Number) as [number, number, number];
  const [hour, minute] = time.split(":").map(Number) as [number, number];
  return Date.UTC(year, month - 1, day, hour, minute) - Math.floor(utc / 60_000) * 60_000;
}
