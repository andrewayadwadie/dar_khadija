import type { components } from "@dar-khadija/api-client";
import type { Locale } from "@dar-khadija/i18n";

/** "What our customers say" (013), shared by the page drawn on the server and by Load more in the browser. */

export type PublicReview = components["schemas"]["PublicReview"];
export type PublicReviews = components["schemas"]["PublicReviews"];

/** The API's own page size, which it does not take from a call. */
export const REVIEWS_PAGE_SIZE = 12;

/** As ProductFilter.MinRatings in the API: fewer say too little to show an average. */
export const MIN_RATINGS = 3;

export const STARS = [5, 4, 3, 2, 1] as const;
export type Stars = (typeof STARS)[number];

/** The `stars` in the address. Anything else means all of them. */
export const readStars = (value: string | string[] | undefined): Stars | undefined =>
  STARS.find((stars) => String(stars) === value);

/** In one fixed order, so the same list has one copy in every cache. */
export const reviewsQuery = (locale: Locale, stars: Stars | undefined, page: number) => ({
  lang: locale,
  ...(stars ? { stars } : {}),
  page,
});

export const reviewsPath = (locale: Locale, stars?: Stars) =>
  `/${locale}/reviews${stars ? `?stars=${stars}` : ""}`;
