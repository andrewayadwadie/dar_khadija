import { expect, it } from "vitest";
import { daysProblem, periodPath, readPeriod } from "./period";

const today = "2026-12-26";
const read = (address: string) => readPeriod(new URLSearchParams(address), today);

it.each([
  ["", { period: "Today" }],
  ["period=Last7", { period: "Last7" }],
  ["period=Last30", { period: "Last30" }],
  ["period=ThisMonth", { period: "ThisMonth" }],
  [
    "period=Custom&from=2026-12-01&to=2026-12-26",
    { period: "Custom", from: "2026-12-01", to: "2026-12-26" },
  ],
] as const)("reads %j from the address, and writes it back", (address, period) => {
  expect(read(address)).toEqual(period);
  // Today is where the page starts, so it is not written.
  expect(periodPath("/ar", period)).toBe(address ? `/ar?${address}` : "/ar");
});

it.each([
  ["period=Yesterday"],
  ["period=last7"],
  ["period=Custom"],
  ["period=Custom&from=2026-12-01"],
  ["period=Custom&from=2026-12-10&to=2026-12-01"],
  ["period=Custom&from=2026-12-10&to=2026-12-27"],
  ["period=Custom&from=2026-02-30&to=2026-03-02"],
  ["period=Custom&from=2025-12-25&to=2026-12-26"],
  ["period=Custom&from=1999-12-31&to=2000-01-01"],
  ["from=2026-12-01&to=2026-12-05"],
])("%s makes no period, so it is today", (address) => {
  expect(read(address)).toEqual({ period: "Today" });
});

it("leaves out days that do not belong to the choice", () => {
  expect(read("period=Last7&from=2026-12-01&to=2026-12-05")).toEqual({ period: "Last7" });
});

it("keeps the period between the pages of a report", () => {
  const period = read("period=Custom&from=2026-12-01&to=2026-12-05&page=3");
  expect(periodPath("/ar/reports/products", period)).toBe(
    "/ar/reports/products?period=Custom&from=2026-12-01&to=2026-12-05",
  );
});

it.each([
  [{ from: "2026-12-01", to: "2026-12-26" }, undefined],
  [{ from: "2025-12-26", to: "2026-12-26" }, undefined], // 366 days.
  [{ from: "2026-12-26", to: "2026-12-26" }, undefined],
  [{}, { field: "from", problem: "missing" }],
  [{ from: "2026-12-01" }, { field: "to", problem: "missing" }],
  [
    { from: "2026-12-10", to: "2026-12-01" },
    { field: "to", problem: "backwards" },
  ],
  [
    { from: "2026-12-10", to: "2026-12-27" },
    { field: "to", problem: "future" },
  ],
  [
    { from: "2025-12-25", to: "2026-12-26" },
    { field: "to", problem: "tooLong" },
  ],
] as const)("%j: %j", (days, problem) => {
  expect(daysProblem(days, today)).toEqual(problem);
});
