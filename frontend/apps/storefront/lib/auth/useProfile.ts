import { type components, useApi } from "@dar-khadija/api-client";
import { useKeepAnswer } from "./useKeepAnswer";

export type Profile = components["schemas"]["CustomerProfile"];

/** Her details as her account has them. A page that guests see too asks only once she is known as a customer. */
export const useProfile = (enabled = true) =>
  useApi().useQuery("get", "/api/v1/me", undefined, { enabled });

/** Shows on the page what the server answered to a change. */
export const useKeepProfile = () =>
  useKeepAnswer<Profile>(useApi().queryOptions("get", "/api/v1/me").queryKey);
