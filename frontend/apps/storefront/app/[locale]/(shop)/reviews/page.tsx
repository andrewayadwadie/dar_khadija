import { BreadcrumbJsonLd } from "@/lib/seo/jsonld";
import { formatNumber, isLocale, type Locale } from "@dar-khadija/i18n";
import { RevealWords, SectionTransition, StaggerItem } from "@dar-khadija/motion";
import { AlertPanel, Breadcrumbs, Button, Rating } from "@dar-khadija/ui";
import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { NuqsAdapter } from "nuqs/adapters/next/app";
import { EmptyState } from "@/components/EmptyState";
import { ReviewCard } from "@/components/reviews/ReviewCard";
import { ReviewList } from "@/components/reviews/ReviewList";
import { ReviewMessages } from "@/components/reviews/ReviewMessages";
import { StarFilter } from "@/components/reviews/StarFilter";
import { getReviews } from "@/lib/api";
import { lastPage, readPage, SERVER_PAGES } from "@/lib/listing";
import { createListingMetadata } from "@/lib/metadata";
import {
  MIN_RATINGS,
  type PublicReviews,
  readStars,
  REVIEWS_PAGE_SIZE,
  reviewsPath,
  type Stars,
} from "@/lib/reviews";

type Props = PageProps<"/[locale]/reviews">;

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const [{ locale }, search] = await Promise.all([params, searchParams]);
  const page = readPage(search.page);
  if (!isLocale(locale) || !page) return {};
  const t = await getTranslations({ locale, namespace: "storefront.reviews" });
  return createListingMetadata(locale, {
    title: t("title"),
    description: t("description"),
    path: "/reviews",
    page,
    filtered: readStars(search.stars) !== undefined,
  });
}

/**
 * Pages 1 to `page`, as on the product lists. Past the last page that the server draws together only that page,
 * so the link to the next one works without JavaScript however far she goes. Null when the API cannot say.
 */
async function readPages(locale: Locale, stars: Stars | undefined, page: number) {
  const first = page > SERVER_PAGES ? page : 1;
  try {
    return await Promise.all(
      Array.from({ length: page - first + 1 }, (_, index) =>
        getReviews(locale, stars, first + index),
      ),
    );
  } catch (error) {
    console.error("The reviews could not be read:", error instanceof Error ? error.message : error);
    return null;
  }
}

/** "What our customers say": every approved comment, the newest first (013 US3). */
export default async function ReviewsPage({ params, searchParams }: Props) {
  const [{ locale }, search] = await Promise.all([params, searchParams]);
  const page = readPage(search.page);
  if (!isLocale(locale) || !page) notFound();
  setRequestLocale(locale);
  const stars = readStars(search.stars);
  const [t, names, nav, pages] = await Promise.all([
    getTranslations({ locale, namespace: "storefront.reviews" }),
    getTranslations({ locale, namespace: "storefront.rate.stars" }),
    getTranslations({ locale, namespace: "storefront.nav" }),
    readPages(locale, stars, page),
  ]);
  const [first] = pages ?? [];
  if (first && page > lastPage(first.total, REVIEWS_PAGE_SIZE)) notFound();

  return (
    <NuqsAdapter>
      <ReviewMessages locale={locale}>
        <div className="mx-auto grid w-full max-w-max grid-cols-1 gap-8 px-4 pt-8 pb-16 md:px-6 lg:pb-24">
          <BreadcrumbJsonLd
            items={[
              { label: nav("home"), href: `/${locale}` },
              { label: t("title"), href: `/${locale}/reviews` },
            ]}
          />
          <Breadcrumbs
            items={[{ label: nav("home"), href: `/${locale}` }, { label: t("title") }]}
            locale={locale}
          />
          <header className="grid gap-3">
            <h1 className="font-display text-display-lg wrap-anywhere text-ink-heading">
              <RevealWords>{t("title")}</RevealWords>
            </h1>
            {first && first.rating.count >= MIN_RATINGS && (
              <Overall rating={first.rating} locale={locale} />
            )}
          </header>
          {/* An empty shop has nothing to filter. */}
          {(stars || !first || first.total > 0) && (
            <StarFilter
              locale={locale}
              current={stars}
              label={t("filter")}
              names={{
                all: t("all"),
                5: names("5"),
                4: names("4"),
                3: names("3"),
                2: names("2"),
                1: names("1"),
              }}
            />
          )}
          {!pages || !first ? (
            <div role="alert" className="grid justify-items-start gap-4">
              <AlertPanel tone="danger">{t("failed")}</AlertPanel>
              <Button href={reviewsPath(locale, stars)} prefetch={false} variant="outline">
                {t("retry")}
              </Button>
            </div>
          ) : first.total === 0 ? (
            stars ? (
              <EmptyState icon="star" title={t("noMatch")}>
                <Button href={reviewsPath(locale)} prefetch={false}>
                  {t("showAll")}
                </Button>
              </EmptyState>
            ) : (
              <EmptyState icon="star" title={t("empty")} lead={t("emptyLead")}>
                <Button href={`/${locale}/new`} prefetch={false}>
                  {t("browse")}
                </Button>
              </EmptyState>
            )
          ) : (
            <SectionTransition>
              <ReviewList
                // Another filter is another list.
                key={stars ?? "all"}
                locale={locale}
                stars={stars}
                total={first.total}
                shown={page}
              >
                {pages.flatMap(({ items }) =>
                  items.map((review) => (
                    <StaggerItem as="li" key={review.id} className="min-w-0">
                      <ReviewCard review={review} locale={locale} />
                    </StaggerItem>
                  )),
                )}
              </ReviewList>
            </SectionTransition>
          )}
        </div>
      </ReviewMessages>
    </NuqsAdapter>
  );
}

/** Every rating of what the shop sells, with and without a comment. The filter does not change it (FR-015). */
async function Overall({
  rating: { average, count },
  locale,
}: {
  rating: PublicReviews["rating"];
  locale: Locale;
}) {
  const t = await getTranslations({ locale, namespace: "storefront.reviews" });
  return (
    <p className="flex flex-wrap items-center gap-2 text-body text-ink">
      <span aria-hidden="true" className="inline-flex">
        <Rating value={average} size={20} locale={locale} />
      </span>
      {t("overall", {
        average: formatNumber(average, locale, { maximumFractionDigits: 1 }),
        count,
        shown: formatNumber(count, locale),
      })}
    </p>
  );
}
