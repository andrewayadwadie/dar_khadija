import type { components } from "@dar-khadija/api-client";
import type { Locale } from "@dar-khadija/i18n";

/** Shared by pages drawn on the server and by Load more in the browser, so both ask for the same list. */

export type ProductCardView = components["schemas"]["ProductCardView"];
export type ProductPage = components["schemas"]["ProductListing"];
export type ProductFacets = components["schemas"]["ProductFacets"];

/** As many as a grid of 2, 3 or 4 columns fills evenly. Every product listing uses it. */
export const LISTING_PAGE_SIZE = 24;

/** How many pages the server draws for an address like `?page=7`; the browser loads the rest. */
export const SERVER_PAGES = 5;

export type ProductSort =
  "recommended" | "newest" | "price_asc" | "price_desc" | "best_selling" | "top_rated";

/** The filters that hold several values, in the order they are written in an address. */
export const VALUE_FILTERS = [
  "categories",
  "types",
  "ages",
  "sizes",
  "colors",
  "materials",
  "occasions",
  "seasons",
  "fits",
] as const;
export type ValueFilter = (typeof VALUE_FILTERS)[number];

/** Every filter of 008 FR-006, by its name in the API. */
export type ListFilters = Partial<Record<ValueFilter, string[]>> & {
  minPrice?: number;
  maxPrice?: number;
  minRating?: number;
  inStock?: boolean;
  onSale?: boolean;
  isNew?: boolean;
  bestSeller?: boolean;
};

/** A category, a collection, or neither: the whole shop, or a search of it with `q`. */
type ListScope =
  | {
      category: string;
      /** Known once the category page was read: adds that category's own tag. Never sent. */
      categoryId?: number;
      collection?: never;
    }
  | { collection: "new" | "best-sellers"; category?: never; categoryId?: never }
  | { category?: never; categoryId?: never; collection?: never };

/** What her address asks of a list: a tag, a text, an order and filters. */
export type ListChoices = {
  /** The slug of the tag she followed. */
  tag?: string;
  /** What she searched for. */
  q?: string;
  sort?: ProductSort;
} & ListFilters;

export type ProductQuery = { page: number } & ListChoices & ListScope;

/** A list without its page: what Load more keeps while it asks for the next one. */
export type ListQuery = Omit<ProductQuery, "page" | "categoryId">;

/** The filters in one fixed order, those that are off left out. */
function filterQuery(query: ListFilters): ListFilters {
  return {
    ...(query.inStock ? { inStock: true } : {}),
    ...(query.onSale ? { onSale: true } : {}),
    ...(query.isNew ? { isNew: true } : {}),
    ...Object.fromEntries(
      VALUE_FILTERS.filter((name) => query[name]?.length).map((name) => [name, query[name]]),
    ),
    ...(query.minPrice === undefined ? {} : { minPrice: query.minPrice }),
    ...(query.maxPrice === undefined ? {} : { maxPrice: query.maxPrice }),
    ...(query.minRating === undefined ? {} : { minRating: query.minRating }),
    ...(query.bestSeller ? { bestSeller: true } : {}),
  };
}

const scopeQuery = (locale: Locale, query: ListQuery) => ({
  lang: locale,
  ...(query.category ? { category: query.category } : {}),
  ...(query.collection ? { collection: query.collection } : {}),
  ...(query.tag ? { tag: query.tag } : {}),
  ...(query.q ? { q: query.q } : {}),
});

/**
 * The parameters in one fixed order, defaults left out, so the same list always has the same address and
 * shares one copy in every cache.
 */
export function listingQuery(locale: Locale, query: ProductQuery | (ListQuery & { page: number })) {
  return {
    ...scopeQuery(locale, query),
    ...(query.sort && query.sort !== "recommended" ? { sort: query.sort } : {}),
    page: query.page,
    pageSize: LISTING_PAGE_SIZE,
    ...filterQuery(query),
  };
}

/** What the counts beside the filters are of: the same list, whatever its order and page. */
export const facetsQuery = (locale: Locale, query: ListQuery) => ({
  ...scopeQuery(locale, query),
  ...filterQuery(query),
});

/**
 * Whether a list depends on what she typed, on a tag or on what she chose in the filter drawer. There are too many of those to
 * keep a copy of each on the storefront; the API has its own.
 */
export const isOneOfMany = (query: ListQuery) =>
  Boolean(query.q) ||
  Boolean(query.tag) ||
  VALUE_FILTERS.some((name) => query[name]?.length) ||
  query.minPrice !== undefined ||
  query.maxPrice !== undefined ||
  query.minRating !== undefined ||
  Boolean(query.bestSeller);

/**
 * The `page` in a listing's address. Page 1 has no query; anything else that is not a page number is not
 * found (null).
 */
export function readPage(value: string | string[] | undefined) {
  if (value === undefined) return 1;
  return typeof value === "string" && /^[1-9][0-9]{0,5}$/.test(value) ? Number(value) : null;
}

/** The last page of a list; an empty list still has page 1. */
export const lastPage = (total: number, pageSize = LISTING_PAGE_SIZE) =>
  Math.max(1, Math.ceil(total / pageSize));
