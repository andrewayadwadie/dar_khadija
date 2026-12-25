import type { components } from "@dar-khadija/api-client";

export type ReviewStatus = components["schemas"]["ReviewStatus"];

/** One status, or every review. What waits for her comes first. */
export const tabs = ["Pending", "Approved", "Declined", "All"] as const satisfies (
  ReviewStatus | "All"
)[];
export type Tab = (typeof tabs)[number];

/** What the address says, so a filtered list can be reloaded, sent and gone back to. */
export interface Filters {
  tab: Tab;
  stars?: number;
  productId?: number;
  /** Off: also the stars that came without a word. */
  withComment: boolean;
  page: number;
}

export const MAX_STARS = 5;

/** Up to nine digits, so that it always fits the API's numbers. */
const whole = (text: string | null) =>
  text !== null && /^[1-9]\d{0,8}$/.test(text) ? Number(text) : undefined;

/** Anything in the address that is not valid is left out. */
export function readFilters(params: Pick<URLSearchParams, "get">): Filters {
  const stars = whole(params.get("stars"));
  return {
    tab: tabs.find((tab) => tab === params.get("status")) ?? "Pending",
    stars: stars !== undefined && stars <= MAX_STARS ? stars : undefined,
    productId: whole(params.get("productId")),
    withComment: params.get("withComment") !== "false",
    page: whole(params.get("page")) ?? 1,
  };
}

/** The address of the list with these filters. */
export function filtersPath(path: string, { tab, stars, productId, withComment, page }: Filters) {
  const params = new URLSearchParams({
    ...(tab !== "Pending" && { status: tab }),
    ...(stars && { stars: String(stars) }),
    ...(productId && { productId: String(productId) }),
    ...(!withComment && { withComment: "false" }),
    ...(page > 1 && { page: String(page) }),
  });
  return params.size > 0 ? `${path}?${params}` : path;
}

/** The same filters for the API, where no status means every review. */
export const listQuery = ({ tab, ...rest }: Filters) => ({
  ...rest,
  status: tab === "All" ? undefined : tab,
});
