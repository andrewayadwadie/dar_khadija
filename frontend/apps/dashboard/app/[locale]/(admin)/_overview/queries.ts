"use client";

import { type components, useApi } from "@dar-khadija/api-client";
import { focusManager, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { usePeriod } from "@/components/PeriodPicker";

export type Sales = components["schemas"]["OverviewSales"];

const OVERVIEW = "/api/v1/admin/overview/";
/** What waits is counted again as often as the menu does. */
export const EVERY_MINUTE = 60_000;
const OLD = 2 * 60_000;

/** They are asked again together (`useFreshFigures`), so that one time is true for all of them. */
const together = { refetchOnWindowFocus: false };

function useQueryOfPeriod() {
  return { params: { query: usePeriod() } };
}

/** The orders placed, which every role with the overview may see. */
export const useOverviewOrders = () =>
  useApi().useQuery("get", `${OVERVIEW}orders`, useQueryOfPeriod(), together);

/** The money, the customers and the chart: only with `overview.full`. */
export const useOverviewSales = () =>
  useApi().useQuery("get", `${OVERVIEW}sales`, useQueryOfPeriod(), together);

/** The best products and coupons: only with `overview.full`. */
export const useOverviewTop = () =>
  useApi().useQuery("get", `${OVERVIEW}top`, useQueryOfPeriod(), together);

/** How many orders have each status now. The orders page asks with the same query. */
export const useOrderCounts = () =>
  useApi().useQuery("get", "/api/v1/admin/orders/counts", undefined, {
    refetchInterval: EVERY_MINUTE,
  });

/** Asks for the figures again when she comes back to the page and they are over two minutes old. */
export function useFreshFigures(updatedAt: number) {
  const queryClient = useQueryClient();
  useEffect(
    () =>
      focusManager.subscribe((isFocused) => {
        if (!isFocused || Date.now() - updatedAt <= OLD) return;
        void queryClient.invalidateQueries({
          predicate: ({ queryKey: [, path] }) =>
            typeof path === "string" && path.startsWith(OVERVIEW),
        });
      }),
    [queryClient, updatedAt],
  );
}

interface Asked {
  isLoading: boolean;
  failureCount: number;
}

/**
 * True once each of them has an answer, or has failed a first time. It stays true when one is asked again,
 * so what opened on it does not close.
 */
export function useSettled(...queries: Asked[]) {
  const isWaiting = queries.some(({ isLoading, failureCount }) => isLoading && failureCount === 0);
  const [isSettled, setSettled] = useState(!isWaiting);
  if (!isWaiting && !isSettled) setSettled(true);
  return isSettled || !isWaiting;
}
