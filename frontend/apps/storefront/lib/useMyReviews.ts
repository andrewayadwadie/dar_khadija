import { type components, useApi } from "@dar-khadija/api-client";
import type { Locale } from "@dar-khadija/i18n";
import { type InfiniteData, useQueryClient } from "@tanstack/react-query";
import { inLanguage } from "./auth/useAddresses";

type MyReviewsPage = components["schemas"]["PagedListOfMyReviewListItem"];
export type MyReview = components["schemas"]["MyReviewListItem"];

const PATH = "/api/v1/me/reviews";
const request = (locale: Locale) => ({ params: inLanguage(locale) });

/** What she sent, the newest first, page by page (013 US4). The shop decides while her page is open. */
export const useMyReviews = (locale: Locale) =>
  useApi().useInfiniteQuery("get", PATH, request(locale), {
    staleTime: 0,
    refetchOnWindowFocus: "always",
    pageParamName: "page",
    initialPageParam: 1,
    getNextPageParam: ({ page, pageSize, total }) =>
      page * pageSize < total ? page + 1 : undefined,
  });

/** Takes a deleted review out of the list at once, then reads the list again, because every page moved up by one. */
export function useDropMyReview(locale: Locale) {
  const client = useQueryClient();
  const { queryKey } = useApi().queryOptions("get", PATH, request(locale));

  return async (productId: number) => {
    // An older answer could still have it.
    await client.cancelQueries({ queryKey });
    client.setQueryData<InfiniteData<MyReviewsPage>>(
      queryKey,
      (data) =>
        data && {
          ...data,
          pages: data.pages.map((page) => ({
            ...page,
            items: page.items.filter(({ product }) => product.id !== productId),
          })),
        },
    );
    void client.invalidateQueries({ queryKey });
  };
}
