"use client";

import { useApi } from "@dar-khadija/api-client";

/** One cache entry for the menu, overview and order list. Only the list polls faster. */
export function useOrderCounts(
  options = { refetchInterval: 60_000, refetchIntervalInBackground: false },
) {
  return useApi().useQuery("get", "/api/v1/admin/orders/counts", undefined, options);
}
