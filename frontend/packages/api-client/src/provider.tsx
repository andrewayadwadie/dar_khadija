"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import createQueryHooks, { type OpenapiQueryClient } from "openapi-react-query";
import { createContext, type ReactNode, useContext, useState } from "react";
import { createApi, type SendRequest } from "./client";
import { ApiError } from "./errors";
import type { paths } from "./schema";

const ApiContext = createContext<OpenapiQueryClient<paths> | null>(null);

const MAX_RETRIES = 2;

function createQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        // Data rendered on the server is not fetched again as soon as the page opens.
        staleTime: 60_000,
        retry: (failures, error) => failures < MAX_RETRIES && !isRefused(error),
      },
    },
  });
}

/** Asking again cannot change a 4xx answer. */
function isRefused(error: unknown) {
  return error instanceof ApiError && error.status >= 400 && error.status < 500;
}

interface ApiProviderProps {
  baseUrl: string;
  /** Replaces the browser's fetch. Read once, when the app opens. */
  fetch?: SendRequest;
  children: ReactNode;
}

/** Wrap an app's layout in this once. */
export function ApiProvider({ baseUrl, fetch, children }: ApiProviderProps) {
  const [queryClient] = useState(createQueryClient);
  const [hooks] = useState(() => createQueryHooks(createApi(baseUrl, fetch)));

  return (
    <QueryClientProvider client={queryClient}>
      <ApiContext value={hooks}>{children}</ApiContext>
    </QueryClientProvider>
  );
}

/** Typed TanStack Query hooks for every endpoint. */
export function useApi() {
  const hooks = useContext(ApiContext);
  if (!hooks) {
    throw new Error("Wrap the app in <ApiProvider> to use API hooks.");
  }
  return hooks;
}
