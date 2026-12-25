"use client";

import { createApi } from "@dar-khadija/api-client";
import type { Locale } from "@dar-khadija/i18n";
import { Stagger, StaggerItem } from "@dar-khadija/motion";
import { Skeleton } from "@dar-khadija/ui";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import {
  type PublicReviews,
  REVIEWS_PAGE_SIZE,
  reviewsPath,
  reviewsQuery,
  type Stars,
} from "@/lib/reviews";
import { MoreLink } from "../listing/MoreLink";
import { useLoadMore } from "../listing/use-load-more";
import { ReviewCard, reviewGrid } from "./ReviewCard";

/** One page through the storefront's own /api, which forwards it to the API. */
async function readPage(
  locale: Locale,
  stars: Stars | undefined,
  page: number,
): Promise<PublicReviews> {
  const { data } = await createApi(window.location.origin).GET("/api/v1/reviews", {
    params: { query: reviewsQuery(locale, stars, page) },
  });
  if (!Array.isArray(data?.items)) throw new Error("The API sent no reviews.");
  return data;
}

/** The cards of /reviews with Load more, as on the product lists (013 US3). */
export function ReviewList({
  locale,
  stars,
  total,
  shown,
  children,
}: {
  locale: Locale;
  /** The filter that is on. */
  stars?: Stars;
  /** Every review in the list. */
  total: number;
  /** The last page the server drew. */
  shown: number;
  /** The cards the server drew, each in its own list item. */
  children: ReactNode;
}) {
  const t = useTranslations("storefront.reviews");
  const { box, extra, placeholders, link } = useLoadMore({
    queryKey: ["reviews", reviewsQuery(locale, stars, shown)],
    read: (page) => readPage(locale, stars, page),
    pageSize: REVIEWS_PAGE_SIZE,
    total,
    shown,
  });

  return (
    <div ref={box} className="grid grid-cols-1 gap-8">
      <Stagger as="ul" className={reviewGrid} aria-label={t("title")}>
        {children}
        {extra.map((review) => (
          <StaggerItem as="li" key={review.id} className="min-w-0">
            <ReviewCard review={review} locale={locale} />
          </StaggerItem>
        ))}
        {Array.from({ length: placeholders }, (_, index) => (
          <li key={`waiting-${index}`} aria-hidden data-card>
            <Skeleton className="h-48 rounded-lg" />
          </li>
        ))}
      </Stagger>
      {link && (
        <MoreLink
          key={link.page}
          link={link}
          path={reviewsPath(locale)}
          params={stars ? { stars: String(stars) } : undefined}
          texts={{ more: t("more"), loading: t("moreLoading"), failed: t("moreFailed") }}
        />
      )}
    </div>
  );
}
