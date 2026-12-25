import { reviewsPath } from "@/lib/reviews";
import { ReviewMessages } from "../reviews/ReviewMessages";
import { ReviewsCarousel } from "./ReviewsCarousel";
import type { SectionProps } from "./section-props";

/** "What our customers say" on the home page (013 US3). Its title leads to all of them. */
export function CustomerReviews({ section, first, locale }: SectionProps) {
  return (
    <ReviewMessages locale={locale}>
      <ReviewsCarousel
        title={section.title ?? ""}
        href={reviewsPath(locale)}
        reviews={section.reviews ?? []}
        first={first}
        locale={locale}
      />
    </ReviewMessages>
  );
}
