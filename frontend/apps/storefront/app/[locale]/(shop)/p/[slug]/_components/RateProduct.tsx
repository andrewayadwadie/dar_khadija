import { formatNumber, type Locale } from "@dar-khadija/i18n";
import { Reveal, RevealWords } from "@dar-khadija/motion";
import { cx, Rating, RatingBars } from "@dar-khadija/ui";
import { getTranslations } from "next-intl/server";
import type { ProductDetailView } from "@/lib/api";
import { RateLauncher } from "./RateLauncher";

/** As ProductFilter.MinRatings in the API: fewer say too little about a product. */
const MIN_RATINGS = 3;

const starValues = [1, 2, 3, 4, 5] as const;

/**
 * How the product was rated, and the way to rate it (013 US1, FR-003). Comments never show here. Drawn on the
 * server; only the button is a browser part.
 */
export async function RateProduct({
  locale,
  productId,
  rating: { average, count, stars },
}: {
  locale: Locale;
  productId: number;
  rating: ProductDetailView["rating"];
}) {
  const t = await getTranslations({ locale, namespace: "storefront.rate" });
  const hasFigures = count >= MIN_RATINGS;
  const num = (value: number, digits = 0) =>
    formatNumber(value, locale, { maximumFractionDigits: digits });

  /** The bars stand from the five stars down, and know only the number of a row. */
  const names = starValues.map((value) => t(`stars.${value}`));

  return (
    // The margin keeps the title clear of the header when an address ends in #rate.
    <section
      id="rate"
      aria-labelledby="rate-title"
      className="group/rate grid min-w-0 scroll-mt-24 grid-cols-1 gap-4 md:gap-5"
    >
      <h2 id="rate-title" className="font-display text-heading-2 text-ink-heading">
        <RevealWords>{t("title")}</RevealWords>
      </h2>
      <Reveal
        className={cx(
          "grid min-w-0 grid-cols-1 items-start gap-6",
          hasFigures && "md:grid-cols-2 md:gap-8 lg:gap-12",
        )}
      >
        {hasFigures ? (
          <div className="grid min-w-0 gap-4">
            <p className="flex flex-wrap items-center gap-2 text-body text-ink">
              <span aria-hidden="true" className="inline-flex">
                <Rating value={average} size={20} locale={locale} />
              </span>
              {t("average", { average: num(average, 1), count, shown: num(count) })}
            </p>
            <RatingBars
              stars={stars}
              rowName={(value, rated) =>
                t("row", { stars: names[value - 1] ?? "", count: rated, shown: num(rated) })
              }
              locale={locale}
            />
          </div>
        ) : (
          <p className="text-body text-ink-muted">{t("few")}</p>
        )}
        <div className={hasFigures ? "min-w-0" : "min-w-0 max-w-160"}>
          <RateLauncher key={productId} locale={locale} productId={productId} />
        </div>
      </Reveal>
    </section>
  );
}
