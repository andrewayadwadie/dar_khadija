"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { NuqsAdapter } from "nuqs/adapters/next/app";
import { type ReactNode, useState } from "react";
import { ShopProvider } from "@/lib/shop/ShopProvider";

/**
 * The browser-side state the shop pages share: one query cache per browser session, and the
 * list state (page, sort, chips) kept in the address. Neither adds anything to the HTML.
 */
export function Providers({ children }: { children: ReactNode }) {
  // Made once per browser tab. On the server each request gets its own, so nothing leaks between shoppers.
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          // The server already sent the first pages; refetching them on focus would only cost data.
          queries: { staleTime: 60_000, refetchOnWindowFocus: false, retry: 1 },
        },
      }),
  );

  return (
    <QueryClientProvider client={queryClient}>
      <NuqsAdapter>
        <ShopProvider>{children}</ShopProvider>
      </NuqsAdapter>
    </QueryClientProvider>
  );
}
