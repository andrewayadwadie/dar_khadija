import { expect, it } from "vitest";
import { chipOf, filtersPath, readFilters, withChip } from "./filters";

const read = (query: string) => readFilters(new URLSearchParams(query));

it("reads every filter from the address", () => {
  expect(read("q=فستان&categoryId=4&status=Active&bestSeller=yes&sort=PriceAsc&page=3")).toEqual({
    q: "فستان",
    categoryId: 4,
    status: "Active",
    bestSeller: true,
    sort: "PriceAsc",
    page: 3,
  });
  expect(read("stock=Low&bestSeller=no")).toEqual({ stock: "Low", bestSeller: false, page: 1 });
});

it("leaves out anything that is not valid", () => {
  expect(
    read("q=%20%20&categoryId=x&status=Gone&stock=Some&bestSeller=maybe&sort=Random&page=0"),
  ).toEqual({
    page: 1,
  });
  expect(read(`q=${"a".repeat(250)}`).q).toHaveLength(200);
});

it("writes the address back, without the defaults", () => {
  expect(filtersPath("/ar/catalog/products", { page: 1 })).toBe("/ar/catalog/products");
  expect(
    filtersPath("/ar/catalog/products", { q: "عباية", bestSeller: false, stock: "Out", page: 2 }),
  ).toBe("/ar/catalog/products?q=%D8%B9%D8%A8%D8%A7%D9%8A%D8%A9&stock=Out&bestSeller=no&page=2");
  expect(filtersPath("", { sort: "Newest", page: 1 })).toBe("");
});

it("keeps one status chip: a status or a stock level, never both", () => {
  expect(chipOf({ page: 1 })).toBe("all");
  expect(chipOf({ status: "Draft", page: 1 })).toBe("Draft");
  expect(chipOf({ stock: "Low", page: 1 })).toBe("Low");
  const filters = { q: "x", status: "Draft" as const, page: 4 };
  expect(withChip(filters, "Out")).toEqual({ q: "x", stock: "Out", page: 1 });
  expect(withChip(filters, "Archived")).toEqual({ q: "x", status: "Archived", page: 1 });
  expect(withChip(filters, "all")).toEqual({ q: "x", page: 1 });
});
