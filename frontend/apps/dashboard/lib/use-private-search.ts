"use client";

import { type ChangeEvent, type KeyboardEvent, useEffect, useId, useState } from "react";

/** How long she can pause while typing before the search follows. */
const SEARCH_DELAY = 400;

/**
 * A search for names, phones or emails. What she types stays in the memory of this page: it is part of
 * no address and of no query key.
 * @param onSearch for a list with pages: a new search begins on the first one.
 */
export function usePrivateSearch(onSearch?: () => void) {
  const instance = useId();
  const [text, setText] = useState("");
  const [search, setSearch] = useState({ q: "", revision: 0 });

  function run() {
    const q = text.trim();
    if (q === search.q) return;
    setSearch({ q, revision: search.revision + 1 });
    onSearch?.();
  }

  useEffect(() => {
    if (text.trim() === search.q) return;
    const timer = setTimeout(run, SEARCH_DELAY);
    return () => clearTimeout(timer);
  });

  return {
    /** What to look for now, for the body of the request. */
    q: search.q || undefined,
    /** Stands for it in a query key. */
    key: `${instance}${search.revision}`,
    /** For the TextField. */
    field: {
      type: "search",
      iconStart: "search",
      value: text,
      onChange: (event: ChangeEvent<HTMLInputElement>) => setText(event.currentTarget.value),
      onKeyDown: (event: KeyboardEvent) => {
        if (event.key === "Enter") run();
      },
    } as const,
  };
}
