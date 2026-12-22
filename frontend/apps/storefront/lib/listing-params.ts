import {
  createLoader,
  createParser,
  parseAsBoolean,
  parseAsNumberLiteral,
  parseAsString,
  parseAsStringLiteral,
} from "nuqs/server";
import {
  type ListChoices,
  type ListFilters,
  type ProductSort,
  VALUE_FILTERS,
  type ValueFilter,
} from "./listing";

/**
 * The tag, text, sort and filters in a listing's address (006 US5, 008 US2), read the same way by the server
 * pages and by the controls in the browser. A default (recommended, a filter that is off) leaves no
 * parameter, and anything unknown counts as the default.
 */

export const SORTS = [
  "recommended",
  "newest",
  "price_asc",
  "price_desc",
  "best_selling",
  "top_rated",
] as const satisfies readonly ProductSort[];

/** The chips in the order they are shown, by their name in the address. */
export const CHIPS = ["inStock", "onSale", "new"] as const;
export type Chip = (typeof CHIPS)[number];

/** The filters that are on or off. The first three are also the quick chips. */
export const FLAGS = [...CHIPS, "bestSeller"] as const;
export type Flag = (typeof FLAGS)[number];

/** The only rating the drawer offers: 4 stars and more. */
export const STARS = 4;

/** The API reads no more of a text, and no more values in one filter. */
export const MAX_TEXT = 100;
const MAX_VALUES = 20;

const slug = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const sizeCode = /^[A-Z0-9][A-Z0-9./ -]{0,9}$/;
const amount = /^\d{1,9}(\.\d{1,2})?$/;

/** `black,navy`: values the API would refuse are left out, as are repeats. */
const parseAsValues = (read: (value: string) => string | null) =>
  createParser<string[]>({
    parse(text) {
      const values = text.split(",").flatMap((value) => read(value.trim()) ?? []);
      return values.length ? [...new Set(values)].slice(0, MAX_VALUES) : null;
    },
    serialize: (values) => values.join(","),
    eq: (one, other) => one.length === other.length && one.every((value, i) => value === other[i]),
  }).withDefault([]);

const parseAsSlug = createParser<string>({
  parse: (text) => (slug.test(text) ? text : null),
  serialize: String,
});

const parseAsSlugs = parseAsValues((value) => (slug.test(value) ? value : null));

const parseAsPrice = createParser<number>({
  parse: (text) => (amount.test(text) ? Number(text) : null),
  serialize: String,
});

export const filterParsers = {
  inStock: parseAsBoolean.withDefault(false),
  onSale: parseAsBoolean.withDefault(false),
  new: parseAsBoolean.withDefault(false),
  categories: parseAsSlugs,
  types: parseAsSlugs,
  ages: parseAsSlugs,
  sizes: parseAsValues((value) =>
    sizeCode.test(value.toUpperCase()) ? value.toUpperCase() : null,
  ),
  colors: parseAsSlugs,
  materials: parseAsSlugs,
  occasions: parseAsSlugs,
  seasons: parseAsSlugs,
  fits: parseAsSlugs,
  minPrice: parseAsPrice,
  maxPrice: parseAsPrice,
  minRating: parseAsNumberLiteral([STARS]),
  bestSeller: parseAsBoolean.withDefault(false),
};

export const listingParsers = {
  tag: parseAsSlug,
  q: parseAsString.withDefault(""),
  sort: parseAsStringLiteral(SORTS).withDefault("recommended"),
  ...filterParsers,
};

/** What she can choose in the drawer: everything but the tag, the text and the order. */
export type FilterChoices = Record<ValueFilter, string[]> &
  Record<Flag, boolean> & {
    minPrice: number | null;
    maxPrice: number | null;
    minRating: number | null;
  };

export type ListingChoices = FilterChoices & { tag: string | null; q: string; sort: ProductSort };

export const noFilters: FilterChoices = {
  inStock: false,
  onSale: false,
  new: false,
  categories: [],
  types: [],
  ages: [],
  sizes: [],
  colors: [],
  materials: [],
  occasions: [],
  seasons: [],
  fits: [],
  minPrice: null,
  maxPrice: null,
  minRating: null,
  bestSeller: false,
};

/** What one parameter alone cannot tell: a lowest price above the highest counts as neither. */
export function tidyChoices<T extends Pick<FilterChoices, "minPrice" | "maxPrice">>(choices: T): T {
  const { minPrice, maxPrice } = choices;
  return minPrice !== null && maxPrice !== null && minPrice > maxPrice
    ? { ...choices, minPrice: null, maxPrice: null }
    : choices;
}

const load = createLoader(listingParsers);

/** The tag, text, sort and filters of a server page's `searchParams`. */
export function loadListingChoices(
  search: Record<string, string | string[] | undefined>,
): ListingChoices {
  const choices = tidyChoices(load(search));
  return { ...choices, q: choices.q.trim().slice(0, MAX_TEXT) };
}

/** The filters as the API's query. */
export const filterChoiceQuery = (choices: FilterChoices): ListFilters => ({
  ...(choices.inStock && { inStock: true }),
  ...(choices.onSale && { onSale: true }),
  ...(choices.new && { isNew: true }),
  ...Object.fromEntries(
    VALUE_FILTERS.filter((name) => choices[name].length).map((name) => [name, choices[name]]),
  ),
  ...(choices.minPrice !== null && { minPrice: choices.minPrice }),
  ...(choices.maxPrice !== null && { maxPrice: choices.maxPrice }),
  ...(choices.minRating !== null && { minRating: choices.minRating }),
  ...(choices.bestSeller && { bestSeller: true }),
});

/** The same choices as the API's query. */
export const choiceQuery = (choices: ListingChoices): ListChoices => ({
  ...(choices.tag && { tag: choices.tag }),
  ...(choices.q && { q: choices.q }),
  ...(choices.sort !== "recommended" && { sort: choices.sort }),
  ...filterChoiceQuery(choices),
});

/** The same choices as the listing's address, always in this order, for the link to the next page. */
export const choiceParams = (choices: ListingChoices): Record<string, string> => ({
  ...(choices.tag && { tag: choices.tag }),
  ...(choices.q && { q: choices.q }),
  ...(choices.sort !== "recommended" && { sort: choices.sort }),
  ...Object.fromEntries(CHIPS.filter((chip) => choices[chip]).map((chip) => [chip, "true"])),
  ...Object.fromEntries(
    VALUE_FILTERS.filter((name) => choices[name].length).map((name) => [
      name,
      choices[name].join(","),
    ]),
  ),
  ...(choices.minPrice !== null && { minPrice: String(choices.minPrice) }),
  ...(choices.maxPrice !== null && { maxPrice: String(choices.maxPrice) }),
  ...(choices.minRating !== null && { minRating: String(choices.minRating) }),
  ...(choices.bestSeller && { bestSeller: "true" }),
});

/**
 * How many filters are on. A price range is one; so is each value of the others. `only` counts without the
 * quick chips, which already show on their own that they are on.
 */
export function countFilters(choices: FilterChoices, only?: "drawer") {
  const flags = only === "drawer" ? (["bestSeller"] as const) : FLAGS;
  return (
    VALUE_FILTERS.reduce((sum, name) => sum + choices[name].length, 0) +
    flags.filter((flag) => choices[flag]).length +
    (choices.minPrice !== null || choices.maxPrice !== null ? 1 : 0) +
    (choices.minRating !== null ? 1 : 0)
  );
}

/**
 * With a filter on, the listing's address with the tag, the text and the sort but no filters, where an empty list
 * leads; otherwise undefined, and an empty list is simply empty.
 */
export function clearChoicesHref(path: string, choices: ListingChoices) {
  if (countFilters(choices) === 0) return undefined;
  const rest = new URLSearchParams(choiceParams({ ...choices, ...noFilters }));
  return rest.size ? `${path}?${rest}` : path;
}
