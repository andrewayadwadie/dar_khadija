import { Shimmer } from "@dar-khadija/motion";
import { cx } from "../cx";

/** Holds the place of something that is loading. Give it the size of the real thing. */
export function Skeleton({ className }: { className?: string }) {
  return <Shimmer className={cx("rounded-sm", className)} />;
}
