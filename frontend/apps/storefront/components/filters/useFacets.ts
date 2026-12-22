import { createApi } from "@dar-khadija/api-client";
import type { Locale } from "@dar-khadija/i18n";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { facetsQuery, type ListQuery, type ProductFacets } from "@/lib/listing";

/** Long enough to join the steps of a moving price thumb, short enough not to notice after a press. */
const PAUSE_MS = 200;

/**
 * What a list can be filtered by, with live counts (008 FR-006). A newer choice cancels the call of an
 * older one, whose counts stay on screen meanwhile.
 */
export function useFacets(locale: Locale, query: ListQuery, enabled: boolean) {
  const wanted = JSON.stringify(facetsQuery(locale, query));
  const [asked, setAsked] = useState(wanted);

  useEffect(() => {
    if (wanted === asked) return;
    const timer = window.setTimeout(() => setAsked(wanted), PAUSE_MS);
    return () => window.clearTimeout(timer);
  }, [wanted, asked]);

  const answer = useQuery({
    queryKey: ["facets", asked],
    queryFn: async ({ signal }): Promise<ProductFacets> => {
      const { data } = await createApi(window.location.origin).GET("/api/v1/search/facets", {
        params: { query: JSON.parse(asked) as ReturnType<typeof facetsQuery> },
        signal,
      });
      if (!data) throw new Error("The API sent no filters.");
      return data;
    },
    placeholderData: keepPreviousData,
    retry: false,
    enabled,
  });

  return {
    facets: answer.data,
    /** Whether the counts are of the choices as they are now. */
    settled: wanted === asked && !answer.isPlaceholderData && !answer.isFetching,
    failed: answer.isError && !answer.isFetching,
    retry: () => void answer.refetch(),
  };
}
