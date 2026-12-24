import type { components } from "@dar-khadija/api-client";

type Schemas = components["schemas"];
export type CouponStatus = Schemas["CouponStatus"];
type CouponType = Schemas["CouponType"];
type CouponSort = Schemas["CouponSort"];

/** What the address says, so a filtered list can be reloaded, sent and gone back to. */
export interface Filters {
  q?: string;
  /** Without one: every coupon that is not archived. */
  status?: CouponStatus;
  type?: CouponType;
  /** Without one: the newest first. */
  sort?: CouponSort;
  page: number;
}

export const statuses = [
  "Active",
  "Scheduled",
  "Exhausted",
  "Expired",
  "Disabled",
  "Archived",
] as const satisfies CouponStatus[];
export const types = ["Percentage", "FixedAmount", "FreeShipping"] as const satisfies CouponType[];
export const sorts = ["Newest", "EndsSoon", "MostUsed"] as const satisfies CouponSort[];
/** The API refuses a longer search. */
export const MAX_SEARCH = 100;

/** Anything in the address that is not valid is left out. */
export function readFilters(params: Pick<URLSearchParams, "get">): Filters {
  const page = params.get("page") ?? "";
  return {
    q: params.get("q")?.trim().slice(0, MAX_SEARCH) || undefined,
    status: statuses.find((status) => status === params.get("status")),
    type: types.find((type) => type === params.get("type")),
    sort: sorts.find((sort) => sort === params.get("sort") && sort !== "Newest"),
    page: /^[1-9]\d{0,8}$/.test(page) ? Number(page) : 1,
  };
}

/** The address of the list with these filters. */
export function filtersPath(path: string, { q, status, type, sort, page }: Filters) {
  const params = new URLSearchParams({
    ...(q && { q }),
    ...(status && { status }),
    ...(type && { type }),
    ...(sort && sort !== "Newest" && { sort }),
    ...(page > 1 && { page: String(page) }),
  });
  return params.size > 0 ? `${path}?${params}` : path;
}

/** Another status starts again from the first page. */
export const withStatus = (filters: Filters, status?: CouponStatus): Filters => ({
  ...filters,
  status,
  page: 1,
});
