"use client";

import { formatDate } from "@dar-khadija/i18n";
import { Badge, type BadgeProps, Icon, Rating, useLocale } from "@dar-khadija/ui";
import { useTranslations } from "next-intl";
import { ProductCover } from "@/components/catalog/ProductCover";
import type { Column } from "@/components/DataTable";
import type { ReviewStatus } from "./filters";
import { type Review, useReviewNames } from "./reviews";

const statusTones: Record<ReviewStatus, BadgeProps["tone"]> = {
  Pending: "warning",
  Approved: "success",
  Declined: "neutral",
};

export function ReviewBadges({
  review: { status, isFeatured },
}: {
  review: Pick<Review, "status" | "isFeatured">;
}) {
  const t = useTranslations("dashboard.reviews");
  return (
    <span className="flex flex-wrap gap-1.5">
      <Badge tone={statusTones[status]}>{t(`statuses.${status}`)}</Badge>
      {isFeatured && <Badge tone="brand">{t("featured")}</Badge>}
    </span>
  );
}

/** The product, and whether shoppers can still see it. */
export function ReviewedProduct({ product }: { product: Review["product"] }) {
  const t = useTranslations("dashboard.reviews");
  const { productName } = useReviewNames();
  const hidden = product.isDeleted ? "deletedProduct" : product.isVisible ? null : "notVisible";
  return (
    <div className="flex items-center gap-3">
      <ProductCover cover={product.cover} />
      <div className="grid min-w-32 justify-items-start gap-1">
        <span className="font-semibold text-ink-heading">{productName(product)}</span>
        {hidden && <Badge>{t(hidden)}</Badge>}
      </div>
    </div>
  );
}

export function Reviewer({ review }: { review: Review }) {
  const t = useTranslations("dashboard.reviews");
  const { name } = useReviewNames();
  return (
    <span className="grid min-w-28 justify-items-start gap-1">
      <bdi>{name(review)}</bdi>
      {review.isVerified && (
        <Badge tone="success">
          <Icon name="check" size={14} />
          {t("verified")}
        </Badge>
      )}
    </span>
  );
}

export function useColumns({ onOpen }: { onOpen: (review: Review) => void }): Column<Review>[] {
  const t = useTranslations("dashboard.reviews");
  const { lang } = useLocale();

  return [
    {
      id: "product",
      header: t("columns.product"),
      cell: ({ product }) => <ReviewedProduct product={product} />,
    },
    {
      id: "review",
      header: t("columns.review"),
      cell: (review) => (
        <div className="grid min-w-64 justify-items-start gap-1">
          <Rating value={review.rating} />
          <button
            type="button"
            aria-haspopup="dialog"
            data-review={review.id}
            onClick={() => onOpen(review)}
            className="rounded-xs text-start hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
          >
            {review.comment === null ? (
              <span className="text-ink-muted">{t("noComment")}</span>
            ) : (
              <span dir="auto" className="line-clamp-3 max-w-prose wrap-anywhere">
                {review.comment}
              </span>
            )}
          </button>
        </div>
      ),
    },
    {
      id: "name",
      header: t("columns.name"),
      cell: (review) => <Reviewer review={review} />,
    },
    {
      id: "date",
      header: t("columns.date"),
      cell: ({ sentAt }) => formatDate(sentAt, lang),
      className: "whitespace-nowrap",
    },
    {
      id: "status",
      header: t("columns.status"),
      cell: (review) => <ReviewBadges review={review} />,
    },
  ];
}
