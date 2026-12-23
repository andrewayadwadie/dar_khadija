import type { components } from "@dar-khadija/api-client";

export type Status = components["schemas"]["OrderStatus"];
export const statuses = [
  "Pending",
  "Confirmed",
  "Preparing",
  "Shipped",
  "Delivered",
  "Cancelled",
  "Returned",
] as const satisfies readonly Status[];

export interface Filters {
  status?: Status;
  late?: true;
  from?: string;
  to?: string;
  governorateId?: number;
  page: number;
}

export const MAX_SEARCH = 100;

function positiveId(value: string | null) {
  if (!value || !/^\d+$/.test(value)) return undefined;
  const number = Number(value);
  return number > 0 && number <= 2_147_483_647 ? number : undefined;
}

function date(value: string | null) {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return undefined;
  if (value < "2000-01-01" || value > "9000-01-01") return undefined;
  const parsed = new Date(value);
  if (!Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value) return value;
}

export function readFilters(params: Pick<URLSearchParams, "get">): Filters {
  const status = statuses.find((one) => one === params.get("status"));
  return {
    status,
    late: params.get("late") === "1" ? true : undefined,
    from: date(params.get("from")),
    to: date(params.get("to")),
    governorateId: positiveId(params.get("governorateId")),
    page: positiveId(params.get("page")) ?? 1,
  };
}

/** Only the filters safe to share go into the address. */
export function filtersPath(
  path: string,
  { status, late, from, to, governorateId, page }: Filters,
) {
  const search = new URLSearchParams();
  if (status) search.set("status", status);
  if (late) search.set("late", "1");
  if (from) search.set("from", from);
  if (to) search.set("to", to);
  if (governorateId) search.set("governorateId", String(governorateId));
  if (page > 1) search.set("page", String(page));
  return search.size ? `${path}?${search}` : path;
}
