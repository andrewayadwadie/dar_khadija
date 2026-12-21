import { createLoader, parseAsBoolean, parseAsStringLiteral } from "nuqs/server";
import type { ListQuery, ProductSort } from "./listing";

/**
 * The sort and the quick chips in a listing's address (006 US5), read the same way by the server pages and
 * by the controls in the browser. A default (recommended, a chip that is off) leaves no parameter, and
 * anything unknown counts as the default.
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

export const listingParsers = {
  sort: parseAsStringLiteral(SORTS).withDefault("recommended"),
  inStock: parseAsBoolean.withDefault(false),
  onSale: parseAsBoolean.withDefault(false),
  new: parseAsBoolean.withDefault(false),
};

export type ListingChoices = {
  sort: ProductSort;
} & Record<Chip, boolean>;

/** The sort and chips of a server page's `searchParams`. */
export const loadListingChoices = createLoader(listingParsers);

/** The same choices as the API's query. */
export const choiceQuery = (
  choices: ListingChoices,
): Pick<ListQuery, "sort" | "inStock" | "onSale" | "isNew"> => ({
  ...(choices.sort !== "recommended" && { sort: choices.sort }),
  ...(choices.inStock && { inStock: true }),
  ...(choices.onSale && { onSale: true }),
  ...(choices.new && { isNew: true }),
});

/** The same choices as the listing's address, for the link to the next page. */
export const choiceParams = (choices: ListingChoices): Record<string, string> => ({
  ...(choices.sort !== "recommended" && { sort: choices.sort }),
  ...Object.fromEntries(CHIPS.filter((chip) => choices[chip]).map((chip) => [chip, "true"])),
});

/**
 * With a chip on, the listing's address with the sort but no chips, where an empty list leads; otherwise
 * undefined, and an empty list is simply empty.
 */
export function clearChoicesHref(path: string, choices: ListingChoices) {
  if (!CHIPS.some((chip) => choices[chip])) return undefined;
  return choices.sort === "recommended" ? path : `${path}?sort=${choices.sort}`;
}
