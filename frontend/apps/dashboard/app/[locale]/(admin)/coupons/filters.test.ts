import { expect, it } from "vitest";
import { filtersPath, readFilters, withStatus } from "./filters";

const read = (query: string) => readFilters(new URLSearchParams(query));

it("reads the address and leaves out what is not valid", () => {
  expect(read("q=%20EID%20&status=Active&page=2")).toEqual({ q: "EID", status: "Active", page: 2 });
  expect(read("q=%20&status=Used&page=-1")).toEqual({ q: undefined, status: undefined, page: 1 });
  expect(read(`q=${"x".repeat(150)}`).q).toHaveLength(100);
});

it("writes only what is chosen", () => {
  expect(filtersPath("/ar/coupons", { page: 1 })).toBe("/ar/coupons");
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
