import type { components } from "@dar-khadija/api-client";
import type { Locale } from "@dar-khadija/i18n";

/** Shared by pages drawn on the server and by Load more in the browser, so both ask for the same list. */

export type ProductCardView = components["schemas"]["ProductCardView"];
export type ProductPage = components["schemas"]["PagedListOfProductCardView"];

/** As many as a grid of 2, 3 or 4 columns fills evenly. Every product listing uses it. */
export const LISTING_PAGE_SIZE = 24;

/** How many pages the server draws for an address like `?page=7`; the browser loads the rest. */
export const SERVER_PAGES = 5;

export type ProductSort =
  "recommended" | "newest" | "price_asc" | "price_desc" | "best_selling" | "top_rated";

export type ProductQuery = {
  page: number;
  sort?: ProductSort;
  inStock?: boolean;
  onSale?: boolean;
  isNew?: boolean;
} & (
  | {
      category: string;
      /** Known once the category page was read: adds that category's own tag. Never sent. */
      categoryId?: number;
      collection?: never;
    }
  | { collection: "new" | "best-sellers"; category?: never; categoryId?: never }
);

/** A list without its page: what Load more keeps while it asks for the next one. */
export type ListQuery = Omit<ProductQuery, "page" | "categoryId">;

/**
 * The parameters in one fixed order, defaults left out, so the same list always has the same address and
 * shares one copy in every cache.
 */
export function listingQuery(locale: Locale, query: ProductQuery | (ListQuery & { page: number })) {
  return {
    lang: locale,
    ...(query.category ? { category: query.category } : {}),
    ...(query.collection ? { collection: query.collection } : {}),
    ...(query.sort && query.sort !== "recommended" ? { sort: query.sort } : {}),
    page: query.page,
    pageSize: LISTING_PAGE_SIZE,
    ...(query.inStock ? { inStock: true } : {}),
    ...(query.onSale ? { onSale: true } : {}),
    ...(query.isNew ? { isNew: true } : {}),
  };
}

/**
 * The `page` in a listing's address. Page 1 has no query; anything else that is not a page number is not
 * found (null).
 */
export function readPage(value: string | string[] | undefined) {
  if (value === undefined) return 1;
  return typeof value === "string" && /^[1-9][0-9]{0,5}$/.test(value) ? Number(value) : null;
}

/** The last page of a list; an empty list still has page 1. */
export const lastPage = (total: number) => Math.max(1, Math.ceil(total / LISTING_PAGE_SIZE));
