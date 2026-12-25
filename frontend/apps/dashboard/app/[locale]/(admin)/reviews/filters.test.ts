import { expect, it } from "vitest";
import { filtersPath, listQuery, readFilters } from "./filters";

const read = (query: string) => readFilters(new URLSearchParams(query));
const usual = { tab: "Pending", withComment: true, page: 1 } as const;

it("starts with the comments that wait for a decision", () => {
  expect(read("")).toEqual(usual);
  expect(filtersPath("/ar/reviews", usual)).toBe("/ar/reviews");
});

it("reads the address and leaves out what is not valid", () => {
  expect(read("status=All&stars=4&productId=12&withComment=false&page=3")).toEqual({
    tab: "All",
    stars: 4,
    productId: 12,
    withComment: false,
    page: 3,
  });
  expect(read("status=Hidden&stars=6&productId=-1&withComment=no&page=0")).toEqual(usual);
  expect(read("stars=4.5&productId=99999999999&page=x")).toEqual(usual);
});

it("writes only what is chosen", () => {
  expect(filtersPath("/ar/reviews", { ...usual, stars: 5, page: 2 })).toBe(
    "/ar/reviews?stars=5&page=2",
  );
  expect(filtersPath("/ar/reviews", { ...usual, tab: "All", withComment: false })).toBe(
    "/ar/reviews?status=All&withComment=false",
  );
});

it("asks the API for every review without a status", () => {
  expect(listQuery({ ...usual, tab: "All" }).status).toBeUndefined();
  expect(listQuery({ ...usual, stars: 1 })).toEqual({
    status: "Pending",
    stars: 1,
    withComment: true,
    page: 1,
  });
});
