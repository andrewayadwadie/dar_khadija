import type { components } from "@dar-khadija/api-client";

export type MessageStatus = components["schemas"]["ContactMessageStatus"];
export type Topic = components["schemas"]["ContactMessageType"];

export const statuses = [
  "New",
  "InProgress",
  "Replied",
  "Closed",
  "Spam",
] as const satisfies readonly MessageStatus[];
export const topics = [
  "Inquiry",
  "Complaint",
  "OrderIssue",
  "Other",
] as const satisfies readonly Topic[];

/** What the address says. What she looks for is not in it, because it can be a name or a phone. */
export interface Filters {
  /** None: every message but spam. */
  status?: MessageStatus;
  type?: Topic;
  page: number;
}

export const MAX_SEARCH = 100;

/** Up to nine digits, so that it always fits the API's numbers. */
const pageNumber = (text: string | null) =>
  text !== null && /^[1-9]\d{0,8}$/.test(text) ? Number(text) : 1;

/** Anything in the address that is not valid is left out. */
export function readFilters(params: Pick<URLSearchParams, "get">): Filters {
  return {
    status: statuses.find((status) => status === params.get("status")),
    type: topics.find((topic) => topic === params.get("type")),
    page: pageNumber(params.get("page")),
  };
}

/** The address of the list with these filters. */
export function filtersPath(path: string, { status, type, page }: Filters) {
  const params = new URLSearchParams({
    ...(status && { status }),
    ...(type && { type }),
    ...(page > 1 && { page: String(page) }),
  });
  return params.size > 0 ? `${path}?${params}` : path;
}
