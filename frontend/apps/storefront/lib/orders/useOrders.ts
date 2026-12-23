import { type components, useApi } from "@dar-khadija/api-client";
import type { Locale } from "@dar-khadija/i18n";
import { inLanguage } from "../auth/useAddresses";
import { useKeepAnswer } from "../auth/useKeepAnswer";

export type Order = components["schemas"]["MyOrderView"];
export type OrderCardData = components["schemas"]["MyOrderListItem"];
export type OrderStatus = components["schemas"]["OrderStatus"];

/** The shop moves an order on while her page is open, so it is read again whenever she comes back to it. */
const alwaysFresh = { staleTime: 0, refetchOnWindowFocus: "always" } as const;

/** Her orders, the newest first, page by page. */
export const useOrders = () =>
  useApi().useInfiniteQuery(
    "get",
    "/api/v1/me/orders",
    {},
    {
      ...alwaysFresh,
      pageParamName: "page",
      initialPageParam: 1,
      getNextPageParam: ({ page, pageSize, total }) =>
        page * pageSize < total ? page + 1 : undefined,
    },
  );

const orderRequest = (locale: Locale, number: string) => ({
  params: { path: { number }, ...inLanguage(locale) },
});

export const useOrder = (locale: Locale, number: string) =>
  useApi().useQuery("get", "/api/v1/me/orders/{number}", orderRequest(locale, number), alwaysFresh);

/** Cancelling answers with the order as it is afterwards. */
export const useKeepOrder = (locale: Locale, number: string) =>
  useKeepAnswer<Order>(
    useApi().queryOptions("get", "/api/v1/me/orders/{number}", orderRequest(locale, number))
      .queryKey,
  );
