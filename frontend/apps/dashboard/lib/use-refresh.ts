"use client";

import { type components, useApi } from "@dar-khadija/api-client";
import { useQueryClient } from "@tanstack/react-query";

type AdminProfile = components["schemas"]["AdminProfile"];

/** Brings what is on screen up to date after a change. */
export function useRefresh() {
  const queryClient = useQueryClient();
  const me = useApi().queryOptions("get", "/api/v1/admin/auth/me").queryKey;
  const refresh = (queryKey: readonly unknown[]) =>
    void queryClient.invalidateQueries({ queryKey });

  return {
    me: () => refresh(me),
    setMe: (admin: AdminProfile) => queryClient.setQueryData(me, admin),
    admins: () => refresh(["get", "/api/v1/admin/users"]),
    sessions: () => refresh(["get", "/api/v1/admin/auth/sessions"]),
  };
}
