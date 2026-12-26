import { expect, it } from "vitest";
import { filtersPath, readFilters } from "./filters";

const read = (query: string) => readFilters(new URLSearchParams(query));

it("starts with every message but spam", () => {
  expect(read("")).toEqual({ page: 1 });
  expect(filtersPath("/ar/messages", { page: 1 })).toBe("/ar/messages");
});

it("reads and writes the address", () => {
  const filters = { status: "InProgress", type: "OrderIssue", page: 3 } as const;
  expect(read("status=InProgress&type=OrderIssue&page=3")).toEqual(filters);
  expect(filtersPath("/ar/messages", filters)).toBe(
    "/ar/messages?status=InProgress&type=OrderIssue&page=3",
  );
});

it("leaves out what is not valid, and never takes a phone or a name from the address", () => {
  expect(read("status=All&type=Praise&page=0")).toEqual({ page: 1 });
  expect(read("page=99999999999")).toEqual({ page: 1 });
  expect(read("status=Spam&q=01001234567")).toEqual({ status: "Spam", page: 1 });
});
