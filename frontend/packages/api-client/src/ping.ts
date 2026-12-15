"use client";

import { useApi } from "./provider";

/** The API's version and time. */
export function usePing() {
  return useApi().useQuery("get", "/api/v1/ping");
}
