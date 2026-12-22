"use client";

import type { Locale } from "@dar-khadija/i18n";
import { Price, StickyActionBar } from "@dar-khadija/ui";
import { useTranslations } from "next-intl";
import { type ReactNode, type RefObject, useEffect, useState } from "react";

/** Grows the observer's root downward by far more than any page is long. */
const BELOW_THE_SCREEN = "100000px";

/** The sticky header's height: a button under the header is out of view too. */
function headerHeight() {
  const value = parseFloat(
    getComputedStyle(document.documentElement).getPropertyValue("--header-height"),
  );
  return Number.isFinite(value) ? value : 0;
}

export interface StickyPrice {
  locale: Locale;
  amount: number;
  compareAt?: number;
}

/**
 * The phone's sticky Add to bag (US7). It slides up once the main button has scrolled up under the header and
 * hides when the main button comes back; it stays hidden while she has not reached it yet and from `md`
 * up. AddToBag hands it the same button, so both run one action and the two are never shown together:
 * the view keeps one primary action.
 */
export function StickyAddBar({
  target,
  price,
  children,
}: {
  /** The main Add to bag button's frame. */
  target: RefObject<HTMLElement | null>;
  price: StickyPrice;
  children: ReactNode;
}) {
  const t = useTranslations("storefront.product.add");
  const [passed, setPassed] = useState(false);

  useEffect(() => {
    const element = target.current;
    if (!element || typeof IntersectionObserver === "undefined") return;
    // The root starts under the header and reaches far below the screen, so the button counts as in
    // view until it slides under the header. A jump from below the screen to above it (a link, scrolling
    // to the end) then still crosses an edge and is reported; with the plain screen both places are
    // "not intersecting" and nothing fires. Starting under the header also keeps a button that ends just
    // above the screen on a short page from flickering the bar when the page settles by a few pixels.
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry) return;
        const top = entry.rootBounds?.top ?? 0;
        setPassed(!entry.isIntersecting && entry.boundingClientRect.bottom <= top);
      },
      { rootMargin: `-${headerHeight()}px 0px ${BELOW_THE_SCREEN} 0px` },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [target]);

  return (
    <StickyActionBar open={passed} label={t("stickyBar")} className="md:hidden">
      {/* Narrow: the old price wraps under the new one, and the discount badge stays in the main block. */}
      <div className="w-min shrink-0 whitespace-nowrap">
        <Price
          amount={price.amount}
          compareAt={price.compareAt}
          locale={price.locale}
          showDiscount={false}
          className="gap-y-0"
        />
      </div>
      <div className="min-w-0 flex-1">{children}</div>
    </StickyActionBar>
  );
}
