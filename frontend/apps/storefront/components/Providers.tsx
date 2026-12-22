"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { type ReactNode, useState } from "react";
import { ShopProvider } from "@/lib/shop/ShopProvider";

/**
 * The browser-side state the shop pages share: one query cache per browser session, her favourites and
 * her bag. It adds nothing to the HTML. The pages that keep a choice in the address (the listings and
 * the product page) bring their own NuqsAdapter, so the others do not download it.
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
      <ShopProvider>{children}</ShopProvider>
    </QueryClientProvider>
  );
}
