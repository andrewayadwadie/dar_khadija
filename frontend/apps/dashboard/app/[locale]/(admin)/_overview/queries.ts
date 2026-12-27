"use client";

import { type components, useApi } from "@dar-khadija/api-client";
import { focusManager, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { usePeriod } from "@/components/PeriodPicker";

export type Sales = components["schemas"]["OverviewSales"];

const OVERVIEW = "/api/v1/admin/overview/";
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
