import { type components, useApi } from "@dar-khadija/api-client";
import { useQueryClient } from "@tanstack/react-query";

export type Profile = components["schemas"]["CustomerProfile"];

/** Her details as her account has them. */
export const useProfile = () => useApi().useQuery("get", "/api/v1/me");

/** Shows on the page what the server answered to a change. */
export function useKeepProfile() {
  const client = useQueryClient();
  const { queryKey } = useApi().queryOptions("get", "/api/v1/me");
  return async (profile: Profile) => {
    // A read that started before the change must not bring the old details back.
    await client.cancelQueries({ queryKey });
    client.setQueryData(queryKey, profile);
  };
}
