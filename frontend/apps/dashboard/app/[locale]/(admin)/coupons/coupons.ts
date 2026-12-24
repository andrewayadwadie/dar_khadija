import type { components } from "@dar-khadija/api-client";
import { useQueryClient } from "@tanstack/react-query";

export type CouponRow = components["schemas"]["CouponRow"];

export const COUPONS = "/api/v1/admin/coupons";
export const COUPON = "/api/v1/admin/coupons/{id}";

/** Reads the list, the coupons and their reports again: each change shows in all of them. */
export function useRefreshCoupons() {
  const queryClient = useQueryClient();
  return () =>
    queryClient.invalidateQueries({
      predicate: ({ queryKey: [, path] }) => typeof path === "string" && path.startsWith(COUPONS),
    });
}
