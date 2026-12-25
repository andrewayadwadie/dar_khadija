import { formatDate, type Locale } from "@dar-khadija/i18n";
import { Badge, cx, Icon, Rating } from "@dar-khadija/ui";
import { useTranslations } from "next-intl";
import Link from "next/link";
import type { PublicReview } from "@/lib/reviews";

/** An approved comment (013 FR-006): in the home section and on /reviews. Plain text, in her own language. */
export function ReviewCard({
  review: { rating, comment, name, isVerified, sentAt, product },
  locale,
  short = false,
}: {
  review: PublicReview;
  locale: Locale;
  /** At most six lines of the comment. /reviews has all of it. */
  short?: boolean;
}) {
  const t = useTranslations("storefront.reviews");

  return (
    <article className="grid h-full min-w-0 grid-cols-1 content-start gap-4 rounded-lg bg-surface-raised p-5 shadow-sm md:p-6">
      <div className="flex min-h-6 flex-wrap items-center justify-between gap-2">
        <Rating value={rating} locale={locale} />
        {isVerified && (
          <Badge tone="success">
            <Icon name="check" size={14} />
            {t("verified")}
          </Badge>
        )}
      </div>
      <blockquote
        dir="auto"
        className={cx("text-body wrap-anywhere whitespace-pre-line", short && "line-clamp-6")}
      >
        {comment}
      </blockquote>
      <div className="mt-auto grid gap-1 border-t border-line pt-3">
        <p className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
          <bdi className="text-label">{name}</bdi>
          <time dateTime={sentAt} className="text-body-sm text-ink-muted">
            {formatDate(sentAt, locale)}
          </time>
        </p>
        <Link
          href={`/${locale}/p/${product.slug}`}
          prefetch={false}
          aria-label={t("product", { name: product.name })}
          className="justify-self-start py-1 text-body-sm wrap-anywhere text-accent-text underline underline-offset-4"
        >
          {product.name}
        </Link>
      </div>
    </article>
  );
}

/** The columns of /reviews. */
export const reviewGrid = "grid grid-cols-1 gap-4 md:grid-cols-2 md:gap-5 lg:grid-cols-3 lg:gap-6";
