import { Skeleton } from "@dar-khadija/ui";

/** As tall as the lines that take its place. */
export function CartSkeleton({ lines }: { lines: number }) {
  return (
    <div aria-hidden>
      {Array.from({ length: lines }, (_, index) => (
        <div key={index} className="flex gap-4 border-b border-line py-4">
          <Skeleton className="aspect-product w-24 flex-none" />
          <div className="grid flex-1 content-between">
            <Skeleton className="h-6 w-3/5" />
            <Skeleton className="h-9 w-full" />
          </div>
        </div>
      ))}
    </div>
  );
}
