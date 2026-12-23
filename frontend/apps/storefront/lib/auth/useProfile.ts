import { type components, useApi } from "@dar-khadija/api-client";
import { useKeepAnswer } from "./useKeepAnswer";

export type Profile = components["schemas"]["CustomerProfile"];

/** Her details as her account has them. */
export const useProfile = () => useApi().useQuery("get", "/api/v1/me");

/** Shows on the page what the server answered to a change. */
export const useKeepProfile = () =>
  useKeepAnswer<Profile>(useApi().queryOptions("get", "/api/v1/me").queryKey);
