import type { Locale } from "@dar-khadija/i18n";
import { Skeleton } from "@dar-khadija/ui";
import { getTranslations } from "next-intl/server";
import { LISTING_PAGE_SIZE } from "@/lib/api";
import { gridClass } from "./ProductGrid";

/**
 * A listing while it loads: the page frame and a full page of cards in the grid's columns. Each card has
 * the card's picture ratio and one line per line of text, so nothing moves when the products arrive.
 */
export async function ListingSkeleton({ locale }: { locale: Locale }) {
  const t = await getTranslations({ locale, namespace: "storefront.listing" });

  return (
    <div
      role="status"
      aria-label={t("loading")}
      className="mx-auto grid max-w-max grid-cols-1 gap-8 px-4 pt-8 pb-16 md:px-6 lg:pb-24"
    >
      <Skeleton className="h-lh w-48 text-body-sm" />
      <div className="grid gap-2">
        <Skeleton className="h-lh w-64 max-w-full text-display-lg" />
        <Skeleton className="h-lh w-24 text-body-sm" />
      </div>
      <ul className={gridClass} aria-hidden>
        {Array.from({ length: LISTING_PAGE_SIZE }, (_, index) => (
          <li key={index} data-card className="grid content-start gap-3">
            <Skeleton className="aspect-product rounded-md" />
            <div className="grid justify-items-start gap-1.5">
              <Skeleton className="h-lh w-1/3 text-caption" />
              <Skeleton className="h-lh w-4/5 text-title" />
              <Skeleton className="h-lh w-1/4 text-body" />
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
