import { createApi } from "@dar-khadija/api-client";
import type { Locale } from "@dar-khadija/i18n";
import { useEffect } from "react";
import { countEvent } from "@/lib/visits";
import { searchText } from "./useSearchSuggest";

/** Texts sent since she came. It lives as long as the tab, so a reload does not count a search twice. */
const KEY = "dk-logged-searches";
const MOST_REMEMBERED = 50;

/** For a browser that keeps nothing. */
let inMemory: string[] = [];

function alreadyLogged(): string[] {
  try {
    const kept: unknown = JSON.parse(window.sessionStorage.getItem(KEY) ?? "[]");
    return Array.isArray(kept) ? kept.filter((text) => typeof text === "string") : [];
  } catch {
    return inMemory;
  }
}

function remember(texts: string[]) {
  inMemory = texts.slice(-MOST_REMEMBERED);
  try {
    window.sessionStorage.setItem(KEY, JSON.stringify(inMemory));
  } catch {
    // Kept in memory until the page is loaded anew.
  }
}

/**
 * Tells the shop's team that this was searched for, once per visit (008 FR-009). The server counts the
 * results and decides what may be kept. Nothing waits for it, and a failure is silent.
 */
export function logSearch(typed: string, locale: Locale) {
  const text = searchText(typed);
  const same = text.toLowerCase();
  const logged = alreadyLogged();
  if (!text || logged.includes(same)) return;
  remember([...logged, same]);
  countEvent("search");
  void createApi(window.location.origin)
    .POST("/api/v1/search/log", {
      params: { query: { lang: locale } },
      body: { q: text },
      // She may already be on her way to another page.
      keepalive: true,
    })
    .catch(() => undefined);
}

/** Logs a text once it has been `active` for `after` ms. A change of either starts the wait again. */
export function useLogSearch(
  text: string,
  locale: Locale,
  { active = true, after = 0 }: { active?: boolean; after?: number } = {},
) {
  useEffect(() => {
    if (!active) return;
    const timer = window.setTimeout(() => logSearch(text, locale), after);
    return () => window.clearTimeout(timer);
  }, [text, locale, active, after]);
}
