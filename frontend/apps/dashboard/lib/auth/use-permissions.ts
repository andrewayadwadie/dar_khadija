"use client";

import { useApi } from "@dar-khadija/api-client";

/** The names used by the API; see Permissions.cs. */
export type Permission =
  | "overview.read"
  | "overview.full"
  | `${"catalog" | "orders" | "coupons" | "reviews" | "customers" | "messages" | "settings"}.${"read" | "write"}`
  | "customers.full"
  | "customers.export"
  | "reports.read"
  | "admins.manage"
  | "audit.read";

/**
 * The signed-in admin and what the role allows. It only decides what to show: the API checks every
 * request itself.
 */
export function usePermissions() {
  const { data: admin, isError, refetch } = useApi().useQuery("get", "/api/v1/admin/auth/me");

  return {
    /** Undefined while loading. */
    admin,
    isError,
    retry: () => void refetch(),
    can: (permission: Permission) => admin?.permissions.includes(permission) ?? false,
  };
}
