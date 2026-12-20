import type { components } from "@dar-khadija/api-client";

type Status = components["schemas"]["ProductStatus"];
type Stock = components["schemas"]["ProductStockFilter"];
export type Sort = components["schemas"]["ProductSort"];

/** What the address says, so a filtered list can be reloaded, sent and gone back to. */
export interface Filters {
  q?: string;
  categoryId?: number;
  status?: Status;
  stock?: Stock;
  bestSeller?: boolean;
  sort?: Sort;
  page: number;
}

export const statuses = ["Active", "Draft", "Archived"] as const satisfies Status[];
export const stockLevels = ["Low", "Out"] as const satisfies Stock[];
export const sorts = [
  "Newest",
  "Oldest",
  "Name",
  "PriceAsc",
  "PriceDesc",
  "StockAsc",
  "Updated",
] as const satisfies Sort[];
/** The API's own order. */
const DEFAULT_SORT: Sort = "Newest";
/** The API refuses a longer search. */
export const MAX_SEARCH = 200;

/** The chips above the list: everything, one status, or one stock level. */
export const chips = ["all", ...statuses, ...stockLevels] as const;
export type Chip = (typeof chips)[number];

const positive = (text: string | null) =>
  text !== null && /^[1-9]\d{0,8}$/.test(text) ? Number(text) : undefined;
const oneOf = <T extends string>(list: readonly T[], text: string | null) =>
  list.find((item) => item === text);

/** Anything in the address that is not valid is left out. */
export function readFilters(params: Pick<URLSearchParams, "get">): Filters {
  const q = params.get("q")?.trim().slice(0, MAX_SEARCH);
  const bestSeller = params.get("bestSeller");
  const sort = oneOf(sorts, params.get("sort"));
  const filters: Filters = {
    q: q || undefined,
    categoryId: positive(params.get("categoryId")),
    status: oneOf(statuses, params.get("status")),
    stock: oneOf(stockLevels, params.get("stock")),
    bestSeller: bestSeller === "yes" ? true : bestSeller === "no" ? false : undefined,
    sort: sort === DEFAULT_SORT ? undefined : sort,
    page: positive(params.get("page")) ?? 1,
  };
  return Object.fromEntries(
    Object.entries(filters).filter(([, value]) => value !== undefined),
  ) as unknown as Filters;
}

/** The address of the list with these filters. The defaults need no mention. */
export function filtersPath(path: string, { page, bestSeller, sort, ...rest }: Filters) {
  const params = new URLSearchParams();
  for (const [name, value] of Object.entries(rest)) {
    if (value !== undefined && value !== "") params.set(name, String(value));
  }
  if (bestSeller !== undefined) params.set("bestSeller", bestSeller ? "yes" : "no");
  if (sort && sort !== DEFAULT_SORT) params.set("sort", sort);
  if (page > 1) params.set("page", String(page));
  return params.size > 0 ? `${path}?${params}` : path;
}

export const chipOf = ({ status, stock }: Filters): Chip => status ?? stock ?? "all";

/** Choosing a chip starts again from the first page. */
export function withChip(current: Filters, chip: Chip): Filters {
  const filters: Filters = { ...current, page: 1 };
  delete filters.status;
  delete filters.stock;
  if (oneOf(statuses, chip)) filters.status = chip as Status;
  if (oneOf(stockLevels, chip)) filters.stock = chip as Stock;
  return filters;
}

/** What the API is asked for. */
export const listQuery = ({ bestSeller, ...filters }: Filters) => ({
  ...filters,
  isBestSeller: bestSeller,
});
