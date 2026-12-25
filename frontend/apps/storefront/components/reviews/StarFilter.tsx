"use client";

import type { Locale } from "@dar-khadija/i18n";
import { ChipLink } from "@dar-khadija/ui";
import { useKeepFocus } from "../listing/keep-focus";
import { reviewsPath, STARS, type Stars } from "@/lib/reviews";

const idOf = (stars?: Stars) => `reviews-stars-${stars ?? "all"}`;

/**
 * The quick filters of /reviews (013 US3): links, so they work without JavaScript. Each starts its list from
 * page 1. The new page is mounted anew, and the chip she pressed takes the focus back.
 */
export function StarFilter({
  locale,
  current,
  label,
  names,
}: {
  locale: Locale;
  /** The filter that is on. */
  current?: Stars;
  label: string;
  /** Of "All" and of each number of stars. */
  names: Record<"all" | Stars, string>;
}) {
  const keepFocus = useKeepFocus();

  return (
    <nav aria-label={label} className="min-w-0">
      <ul className="flex flex-wrap gap-2">
        {[undefined, ...STARS].map((stars) => (
          <li key={idOf(stars)}>
            <ChipLink
              id={idOf(stars)}
              href={reviewsPath(locale, stars)}
              current={stars === current}
              prefetch={false}
              scroll={false}
              onClick={() => keepFocus(idOf(stars))}
            >
              {names[stars ?? "all"]}
            </ChipLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}
