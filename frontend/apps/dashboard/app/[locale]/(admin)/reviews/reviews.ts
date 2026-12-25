"use client";

import { type components, useApi } from "@dar-khadija/api-client";
import { useLocale } from "@dar-khadija/ui";
import { useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useProductName } from "../catalog/products/products";

export type Review = components["schemas"]["AdminReviewView"];

export const REVIEWS = "/api/v1/admin/reviews";
export const COUNTS = "/api/v1/admin/reviews/counts";
export const REVIEW = "/api/v1/admin/reviews/{id}";
/** The API decides on at most twice as many at once. */
export const PAGE_SIZE = 50;
export const MAX_NOTE = 500;

const COUNTS_EVERY = 60_000;

/** How many reviews have each status. The menu and the tabs ask with one voice. */
export function useReviewCounts({ withComment = true } = {}) {
  return useApi().useQuery(
    "get",
    COUNTS,
    { params: { query: { withComment } } },
    { refetchInterval: COUNTS_EVERY },
  );
}

/** Reads the lists and the counts again, after every change. */
export function useRefreshReviews() {
  const queryClient = useQueryClient();
  return () =>
    Promise.all(
      [REVIEWS, COUNTS].map((path) => queryClient.invalidateQueries({ queryKey: ["get", path] })),
    );
}

/** What a review is called: whose it is, and for which product. */
export function useReviewNames() {
  const t = useTranslations("dashboard.reviews");
  const { lang } = useLocale();
  const productName = useProductName();
  const name = ({ nameAr, nameEn }: Pick<Review, "nameAr" | "nameEn">) =>
    (lang === "ar" ? nameAr : nameEn) ?? t("deletedAccount");

  return {
    name,
    productName,
    rowName: (review: Review) =>
      t("rowName", { name: name(review), product: productName(review.product) }),
  };
}

/** Deleting an account takes the name, the comment and the note with it. */
export const isErased = ({ nameAr, nameEn }: Review) => nameAr === null && nameEn === null;
