import { formatDate, type Locale } from "@dar-khadija/i18n";
import { Badge, Button, ProductImage, Rating, Skeleton } from "@dar-khadija/ui";
import { useTranslations } from "next-intl";
import Link from "next/link";
import type { MyReview } from "@/lib/useMyReviews";
import { storedImageOptions } from "../StoredImage";
import { reviewTones } from "./review-tones";

const card = "grid grid-cols-1 gap-4 rounded-lg bg-surface-raised p-5 shadow-sm md:p-6";

/** One of her reviews with what became of it (013 FR-016). It is changed in the form on the product's page. */
export function MyReviewCard({
  item: { product, review },
  locale,
  onDelete,
}: {
  item: MyReview;
  locale: Locale;
  onDelete: () => void;
}) {
  const t = useTranslations("storefront.account.reviews");
  const rate = useTranslations("storefront.rate");
  const { name, slug, imageUrl } = product;
  const { rating, comment, status, sentAt } = review;
  const page = slug && `/${locale}/p/${slug}`;

  return (
    <article data-my-review={product.id} className={card}>
      <div className="flex items-start gap-4">
        <ProductImage
          src={imageUrl ?? undefined}
          alt=""
          sizes="56px"
          iconSize={20}
          {...storedImageOptions}
          className="w-14 flex-none rounded-sm"
        />
        <div className="grid min-w-0 flex-1 justify-items-start gap-1">
          <h2 tabIndex={-1} className="text-title-lg wrap-anywhere text-ink-heading outline-none">
            {page ? (
              <Link href={page} prefetch={false}>
                {name}
              </Link>
            ) : (
              name
            )}
          </h2>
          <p className="text-body-sm text-ink-muted">
            {t("sent", { date: formatDate(sentAt, locale) })}
          </p>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Rating value={rating} size={20} locale={locale} />
        {/* Stars without a comment have nothing to be published. */}
        {status !== "COUNTED" && (
          <Badge tone={reviewTones[status]}>{rate(`status.${status}`)}</Badge>
        )}
      </div>
      {comment && (
        <p dir="auto" className="text-body wrap-anywhere whitespace-pre-line text-ink">
          {comment}
        </p>
      )}
      {!page && <p className="text-body-sm text-ink-muted">{t("gone")}</p>}
      <div className="flex flex-wrap gap-3">
        {page && (
          <Button
            variant="outline"
            href={`${page}#rate`}
            prefetch={false}
            aria-label={t("editNamed", { name })}
          >
            {rate("edit")}
          </Button>
        )}
        <Button
          variant="ghost"
          aria-label={t("deleteNamed", { name })}
          aria-haspopup="dialog"
          onClick={onDelete}
        >
          {rate("delete")}
        </Button>
      </div>
    </article>
  );
}

/** As high as a card with one line of comment. */
export function MyReviewPlaceholder() {
  return (
    <div aria-hidden className={card}>
      <div className="flex gap-4">
        <Skeleton className="h-17.5 w-14" />
        <Skeleton className="h-13 w-1/2" />
      </div>
      <Skeleton className="h-6 w-28" />
      <Skeleton className="h-7" />
      <Skeleton className="h-11.5 w-1/2" />
    </div>
  );
}
