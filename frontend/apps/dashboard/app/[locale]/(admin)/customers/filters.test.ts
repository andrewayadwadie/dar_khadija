import { expect, it } from "vitest";
import { type Filters, filtersPath, hasFilters, readFilters } from "./filters";

const read = (text: string) => readFilters(new URLSearchParams(text));

it("keeps every filter in the address, and what she looks for out of it", () => {
  const address =
    "gender=Female&ageFrom=18&ageTo=35&hasOrders=false&isBlocked=true&registeredFrom=2026-12-01&registeredTo=2026-12-26&sort=MostSpent&page=3";
  const filters = read(`${address}&q=01001234567`);
  expect(filters).toEqual({
    gender: "Female",
    ageFrom: 18,
    ageTo: 35,
    hasOrders: false,
    isBlocked: true,
    registeredFrom: "2026-12-01",
    registeredTo: "2026-12-26",
    sort: "MostSpent",
    page: 3,
  });
  expect(filtersPath("/ar/customers", filters)).toBe(`/ar/customers?${address}`);
});

it("leaves out what is not valid, and what goes without saying", () => {
  expect(
    read(
      "gender=Other&ageFrom=-1&ageTo=121&hasOrders=1&isBlocked=&registeredFrom=2026-02-30&registeredTo=0202-12-01&sort=Newest&page=0",
    ),
  ).toEqual({ page: 1 });
  expect(filtersPath("/ar/customers", { page: 1 })).toBe("/ar/customers");
  expect(read("ageFrom=0&ageTo=120")).toEqual({ ageFrom: 0, ageTo: 120, page: 1 });
});

it("knows a filtered list from one that is only sorted or turned", () => {
  const says = (filters: Partial<Filters>) => hasFilters({ page: 1, ...filters });
  expect(says({})).toBe(false);
  expect(says({ sort: "Name", page: 4 })).toBe(false);
  expect(says({ hasOrders: false })).toBe(true);
  expect(says({ ageFrom: 0 })).toBe(true);
});
