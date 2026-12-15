import createFetchClient, { type Client } from "openapi-fetch";
import { ApiError } from "./errors";
import type { paths } from "./schema";

export type Api = Client<paths>;

/** A typed client for the given API address. Every failure is thrown as an {@link ApiError}. */
export function createApi(baseUrl: string): Api {
  const api = createFetchClient<paths>({ baseUrl, credentials: "include" });

  api.use({
    async onResponse({ response }) {
      if (!response.ok) {
        throw await ApiError.fromResponse(response);
      }
    },
    onError({ error }) {
      return error instanceof ApiError ? error : ApiError.fromNetwork(error);
    },
  });

  return api;
}
