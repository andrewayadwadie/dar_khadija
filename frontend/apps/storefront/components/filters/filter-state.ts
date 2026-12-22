import { parseAsInteger, useQueryStates } from "nuqs";
import { useTransition } from "react";
import { type FilterChoices, filterParsers, noFilters, tidyChoices } from "@/lib/listing-params";
import { useKeepFocus } from "../listing/keep-focus";

/** The control that keeps the focus after a change: the chip she pressed is gone. */
export const FILTER_BUTTON_ID = "listing-filters";

/**
 * The filters in the address (008 FR-008). A change is a new entry in the history, so back undoes it, and
 * the list starts again from page 1; the text and the sort stay as they are.
 */
export function useFilterState() {
  const [pending, startTransition] = useTransition();
  const keepFocus = useKeepFocus();
  const [choices, setChoices] = useQueryStates(
    { ...filterParsers, page: parseAsInteger },
    { history: "push", shallow: false, scroll: false, startTransition },
  );

  function change(next: Partial<FilterChoices>) {
    // Now, because the page may be updated in place, and again if it is mounted anew.
    document.getElementById(FILTER_BUTTON_ID)?.focus({ preventScroll: true });
    keepFocus(FILTER_BUTTON_ID);
    // The only rating there is comes from the parser itself, so the wider type is safe here.
    void setChoices({ ...next, page: null } as Parameters<typeof setChoices>[0]);
  }

  return {
    choices: tidyChoices<FilterChoices>(choices),
    change,
    clear: () => change(noFilters),
    pending,
  };
}
