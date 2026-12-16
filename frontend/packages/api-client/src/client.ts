import createFetchClient, { type Client } from "openapi-fetch";
import { ApiError } from "./errors";
import type { paths } from "./schema";

export type Api = Client<paths>;

/** Sends a request. The dashboard uses its own, which adds the admin's token. */
export type SendRequest = (request: Request) => Promise<Response>;

/** A typed client for the given API address. Every failure is thrown as an {@link ApiError}. */
export function createApi(baseUrl: string, send?: SendRequest): Api {
  const api = createFetchClient<paths>({ baseUrl, credentials: "include", fetch: send });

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
