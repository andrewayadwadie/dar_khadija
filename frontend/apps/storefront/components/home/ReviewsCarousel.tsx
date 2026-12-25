"use client";

import { directionOf, formatNumber, type Locale } from "@dar-khadija/i18n";
import { IconButton } from "@dar-khadija/ui";
import { useTranslations } from "next-intl";
import { useEffect, useId, useRef, useState } from "react";
import type { PublicReview } from "@/lib/reviews";
import { ReviewCard } from "../reviews/ReviewCard";
import { HomeSection } from "./HomeSection";

const stride = (track: HTMLUListElement) =>
  Math.abs(
    (track.children[1] as HTMLElement).offsetLeft - (track.children[0] as HTMLElement).offsetLeft,
  );

export function ReviewsCarousel({
  title,
  href,
  reviews,
  locale,
  first = false,
}: {
  title: string;
  /** Where all of them are. */
  href?: string;
  reviews: PublicReview[];
  locale: Locale;
  first?: boolean;
}) {
  const t = useTranslations("storefront.reviews");
  const trackId = useId();
  const track = useRef<HTMLUListElement>(null);
  const [{ firstVisible, lastVisible, atStart, atEnd }, setPosition] = useState({
    firstVisible: 1,
    lastVisible: 1,
    atStart: true,
    atEnd: true,
  });

  function measure(list: HTMLUListElement) {
    const max = Math.max(0, list.scrollWidth - list.clientWidth);
    const offset = Math.min(Math.abs(list.scrollLeft), max);
    const step = list.children.length > 1 ? stride(list) : 0;
    const first = step ? Math.round(offset / step) + 1 : 1;
    const shown = step ? Math.max(1, Math.round(list.clientWidth / step)) : 1;
    setPosition({
      firstVisible: first,
      lastVisible: Math.min(first + shown - 1, list.children.length),
      atStart: offset <= 1,
      atEnd: max - offset <= 1,
    });
  }

  useEffect(() => {
    const list = track.current;
    if (!list) return;
    const observer = new ResizeObserver(() => measure(list));
    observer.observe(list);
    return () => observer.disconnect();
  }, [reviews.length]);

  if (!reviews.length) return null;
  const dir = directionOf(locale);

  function move(direction: -1 | 1) {
    const list = track.current;
    if (!list || (direction === -1 ? atStart : atEnd)) return;
    const max = list.scrollWidth - list.clientWidth;
    const offset = Math.min(max, Math.max(0, (firstVisible - 1 + direction) * stride(list)));
    list.scrollTo({ left: dir === "rtl" && offset ? -offset : offset });
  }

  return (
    <HomeSection first={first} title={title} href={href} className="grid min-w-0 gap-4 md:gap-5">
      <ul
        ref={track}
        id={trackId}
        dir={dir}
        aria-label={title}
        tabIndex={atStart && atEnd ? undefined : 0}
        onScroll={(event) => measure(event.currentTarget)}
        className="relative grid grid-flow-col auto-cols-[100%] snap-x snap-mandatory gap-3 overflow-x-auto scroll-px-1 px-1 pb-2 motion-safe:scroll-smooth lg:auto-cols-[calc((100%_-_3rem)/3)] lg:gap-6"
      >
        {reviews.map((review) => (
          <li key={review.id} className="min-w-0 snap-start">
            <ReviewCard review={review} locale={locale} short />
          </li>
        ))}
      </ul>
      {reviews.length > 1 && (
        <div dir={dir} className="flex justify-end gap-2">
          <IconButton
            icon="chevron-start"
            label={t("previous")}
            variant="outline"
            aria-controls={trackId}
            aria-disabled={atStart}
            className="aria-disabled:opacity-45"
            onClick={() => move(-1)}
          />
          <IconButton
            icon="chevron-end"
            label={t("next")}
            variant="outline"
            aria-controls={trackId}
            aria-disabled={atEnd}
            className="aria-disabled:opacity-45"
            onClick={() => move(1)}
          />
        </div>
      )}
      <p role="status" aria-atomic="true" className="sr-only">
        {firstVisible === lastVisible
          ? t("position", {
              first: formatNumber(firstVisible, locale),
              total: formatNumber(reviews.length, locale),
            })
          : t("range", {
              first: formatNumber(firstVisible, locale),
              last: formatNumber(lastVisible, locale),
              total: formatNumber(reviews.length, locale),
            })}
      </p>
    </HomeSection>
  );
}
