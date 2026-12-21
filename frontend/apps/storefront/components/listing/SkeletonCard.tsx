import { Skeleton } from "@dar-khadija/ui";

/** A card while it loads: the card's picture ratio and one line per line of text. */
export function SkeletonCard() {
  return (
    <li data-card aria-hidden className="grid content-start gap-3">
      <Skeleton className="aspect-product rounded-md" />
      <div className="grid justify-items-start gap-1.5">
        <Skeleton className="h-lh w-1/3 text-caption" />
        <Skeleton className="h-lh w-4/5 text-title" />
        <Skeleton className="h-lh w-1/4 text-body" />
      </div>
    </li>
  );
}
