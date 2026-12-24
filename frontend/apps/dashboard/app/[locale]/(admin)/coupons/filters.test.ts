import { expect, it } from "vitest";
import { filtersPath, readFilters, withStatus } from "./filters";

const read = (query: string) => readFilters(new URLSearchParams(query));

it("reads the address and leaves out what is not valid", () => {
  expect(read("q=%20EID%20&status=Active&type=FixedAmount&sort=EndsSoon&page=2")).toEqual({
    q: "EID",
    status: "Active",
    type: "FixedAmount",
    sort: "EndsSoon",
    page: 2,
  });
  expect(read("q=%20&status=Used&type=Gift&sort=Name&page=-1")).toEqual({ page: 1 });
  expect(read(`q=${"x".repeat(150)}`).q).toHaveLength(100);
});

it("writes only what is chosen", () => {
  expect(filtersPath("/ar/coupons", { page: 1 })).toBe("/ar/coupons");
  // The usual order is not a choice.
  expect(filtersPath("/ar/coupons", { sort: "Newest", page: 1 })).toBe("/ar/coupons");
  expect(filtersPath("/ar/coupons", { type: "FreeShipping", sort: "MostUsed", page: 1 })).toBe(
    "/ar/coupons?type=FreeShipping&sort=MostUsed",
  );
  expect(filtersPath("/ar/coupons", { q: "عيد", status: "Expired", page: 3 })).toBe(
    `/ar/coupons?q=${encodeURIComponent("عيد")}&status=Expired&page=3`,
  );
});

it("starts from the first page with another status", () => {
  expect(withStatus({ q: "EID", status: "Active", page: 4 }, undefined)).toEqual({
    q: "EID",
    status: undefined,
    page: 1,
  });
});
