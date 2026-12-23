import { ApiError, useApi } from "@dar-khadija/api-client";
import type { Locale } from "@dar-khadija/i18n";
import { keepPreviousData } from "@tanstack/react-query";

/**
 * What she would order now, with the delivery to `governorateId` once she has chosen where. It is never read again by
 * itself: a total must not change silently under her finger. Placing the order compares, and says what is different.
 */
export const useQuote = (locale: Locale, governorateId: number | undefined, enabled: boolean) =>
  useApi().useQuery(
    "get",
    "/api/v1/checkout",
    { params: { query: { lang: locale, governorateId } } },
    {
      enabled,
      // Nothing old: it is the price she pays. The pieces stay on the page while the delivery is worked out.
      staleTime: 0,
      gcTime: 0,
      placeholderData: keepPreviousData,
      refetchOnWindowFocus: false,
      refetchOnReconnect: false,
    },
  );

/** Another request of hers was in the way. The same key goes out again, so it can never make a second order. */
const wasInTheWay = (error: unknown) =>
  error instanceof ApiError && error.code === "CONCURRENCY_CONFLICT";

export const usePlaceOrder = () =>
  useApi().useMutation("post", "/api/v1/checkout/place-order", {
    retry: (failures, error) => failures === 0 && wasInTheWay(error),
    retryDelay: 300,
    // Without a connection it fails at once. Waiting for one would place the order by itself, long after her press.
    networkMode: "always",
  });
