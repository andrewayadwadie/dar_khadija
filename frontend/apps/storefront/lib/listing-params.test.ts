import { describe, expect, it } from "vitest";
import {
  choiceParams,
  choiceQuery,
  clearChoicesHref,
  countFilters,
  loadListingChoices,
  noFilters,
} from "./listing-params";

/** Every parameter, in the order they are always written. */
const everything = {
  tag: "evening-dresses",
  q: "فستان سهرة",
  sort: "price_asc",
  inStock: "true",
  onSale: "true",
  new: "true",
  categories: "dresses,abayas",
  types: "evening-dress",
  ages: "teens",
  sizes: "M,XL",
  colors: "black,navy",
  materials: "crepe",
  occasions: "wedding",
  seasons: "summer",
  fits: "loose",
  minPrice: "500",
  maxPrice: "1500.5",
  minRating: "4",
  bestSeller: "true",
};

describe("the choices in a listing's address", () => {
  it("are read and written back in one fixed order, whatever order they come in", () => {
    const shuffled = Object.fromEntries(Object.entries(everything).reverse());
    const written = choiceParams(loadListingChoices(shuffled));
    expect(written).toEqual(everything);
    expect(Object.keys(written)).toEqual(Object.keys(everything));
  });

  it("become the API's query, where new is isNew", () => {
    expect(choiceQuery(loadListingChoices(everything))).toEqual({
      tag: "evening-dresses",
      q: "فستان سهرة",
      sort: "price_asc",
      inStock: true,
      onSale: true,
      isNew: true,
      categories: ["dresses", "abayas"],
      types: ["evening-dress"],
      ages: ["teens"],
      sizes: ["M", "XL"],
      colors: ["black", "navy"],
      materials: ["crepe"],
      occasions: ["wedding"],
      seasons: ["summer"],
      fits: ["loose"],
      minPrice: 500,
      maxPrice: 1500.5,
      minRating: 4,
      bestSeller: true,
    });
  });

  it("leave out what is off or the default", () => {
    const choices = loadListingChoices({ sort: "recommended", inStock: "false", colors: "" });
    expect(choices).toEqual({ tag: null, q: "", sort: "recommended", ...noFilters });
    expect(choiceParams(choices)).toEqual({});
    expect(choiceQuery(choices)).toEqual({});
  });

  it.each([
    ["an unknown order", { sort: "cheapest" }],
    ["an unknown chip value", { onSale: "yes" }],
    ["values that are no slugs", { colors: "Black!,<b>", types: "_" }],
    ["a size that cannot be one", { sizes: "a-very-long-size" }],
    ["a price that is no amount", { minPrice: "-5", maxPrice: "1e9" }],
    ["a tag that is no slug", { tag: "Evening Dresses" }],
    ["another rating", { minRating: "3" }],
    ["a lowest price above the highest", { minPrice: "900", maxPrice: "100" }],
    ["a parameter it does not know", { fabric: "silk" }],
  ])("ignore %s", (_, search) => {
    expect(choiceParams(loadListingChoices(search))).toEqual({});
  });

  it("keep the good values beside a bad one, once each, and no more than the API takes", () => {
    expect(loadListingChoices({ colors: "black,NAVY,black,red" }).colors).toEqual(["black", "red"]);
    expect(loadListingChoices({ sizes: "m, xl" }).sizes).toEqual(["M", "XL"]);
    const many = Array.from({ length: 25 }, (_, index) => `c${index}`).join(",");
    expect(loadListingChoices({ colors: many }).colors).toHaveLength(20);
    expect(loadListingChoices({ q: `  ${"ف".repeat(120)}` }).q).toHaveLength(100);
  });

  it("are counted by value, with a price range as one", () => {
    const choices = loadListingChoices(everything);
    expect(countFilters(choices)).toBe(18);
    // The quick chips show on their own that they are on.
    expect(countFilters(choices, "drawer")).toBe(15);
    expect(countFilters(loadListingChoices({ q: "عباية", sort: "newest" }))).toBe(0);
  });

  it("are cleared, but not the tag, the text and the order", () => {
    expect(clearChoicesHref("/ar/search", loadListingChoices(everything))).toBe(
      `/ar/search?${new URLSearchParams({ tag: "evening-dresses", q: "فستان سهرة", sort: "price_asc" })}`,
    );
    expect(clearChoicesHref("/ar/new", loadListingChoices({ onSale: "true" }))).toBe("/ar/new");
    expect(clearChoicesHref("/ar/new", loadListingChoices({ sort: "newest" }))).toBeUndefined();
  });
});
