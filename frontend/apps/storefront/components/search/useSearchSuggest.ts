import { type components, createApi } from "@dar-khadija/api-client";
import type { Locale } from "@dar-khadija/i18n";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { MAX_TEXT } from "@/lib/listing-params";

export type SearchSuggestions = components["schemas"]["SearchSuggestions"];

const PAUSE_MS = 300;
const MIN_LETTERS = 2;

/** What is really asked for: nothing until there are two letters, and no more than the API reads. */
export function searchText(typed: string) {
  const text = typed.trim().replace(/\s+/g, " ").slice(0, MAX_TEXT);
  return text.length < MIN_LETTERS ? "" : text;
}

/**
 * Suggestions for what is in the search field (008 FR-001): asked once she stops typing for a moment. A
 * newer text cancels the call of an older one, whose answer stays on screen meanwhile. With no text they
 * are where to start looking.
 */
export function useSearchSuggest(typed: string, locale: Locale) {
  const wanted = searchText(typed);
  const [asked, setAsked] = useState(wanted);

  useEffect(() => {
    if (wanted === asked) return;
    // An emptied field has nothing to wait for.
    const timer = window.setTimeout(() => setAsked(wanted), wanted ? PAUSE_MS : 0);
    return () => window.clearTimeout(timer);
  }, [wanted, asked]);

  const answer = useQuery({
    queryKey: ["search-suggest", locale, asked],
    queryFn: async ({ signal }): Promise<SearchSuggestions> => {
      const { data } = await createApi(window.location.origin).GET("/api/v1/search/suggest", {
        params: { query: { ...(asked && { q: asked }), lang: locale } },
        signal,
      });
      if (!Array.isArray(data?.products)) throw new Error("The API sent no suggestions.");
      return data;
    },
    placeholderData: keepPreviousData,
    // The next letter asks again anyway, and a refusal for asking too often must not ask more.
    retry: false,
  });

  const settled = wanted === asked && !answer.isPlaceholderData && !answer.isFetching;
  return {
    /** Of the latest text that was answered. */
    data: answer.data,
    /** Whether `data` is about what the field says now. */
    settled,
    /** The text the answer is for, once settled. */
    text: asked,
    failed: answer.isError && settled,
  };
}
