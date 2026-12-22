"use client";

import type { Locale } from "@dar-khadija/i18n";
import { useLogSearch } from "./useLogSearch";

/** On the results page: notes the text it opened with. Filters, sorting and more pages keep the text. */
export function LogSearch({ text, locale }: { text: string; locale: Locale }) {
  useLogSearch(text, locale);
  return null;
}
