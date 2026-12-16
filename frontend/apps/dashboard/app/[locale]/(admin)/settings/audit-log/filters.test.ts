import { expect, it } from "vitest";
import { filtersPath, readFilters } from "./filters";

const read = (query: string) => readFilters(new URLSearchParams(query));

it("reads what it wrote", () => {
  const filters = {
    adminId: 3,
    entityType: "AdminUser",
    from: "2026-12-01",
    to: "2026-12-16",
    page: 2,
  };
  const path = filtersPath("/ar/settings/audit-log", filters);

  expect(read(path.split("?")[1] ?? "")).toEqual(filters);
});

it("keeps the address short without filters", () => {
  expect(filtersPath("/ar/settings/audit-log", read(""))).toBe("/ar/settings/audit-log");
});

it.each([
  "adminId=abc",
  "adminId=-1",
  "adminId=1e99",
  "entityType=Nothing",
  "from=yesterday",
  "to=2026-13-40",
  "page=0",
])("leaves out %s", (query) => {
  expect(filtersPath("/log", read(query))).toBe("/log");
});
