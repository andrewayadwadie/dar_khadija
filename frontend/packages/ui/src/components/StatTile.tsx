import { cx } from "../cx";
import { Skeleton } from "./Skeleton";

export interface StatChange {
  /** None also when there is nothing to compare with. */
  trend: "up" | "down" | "none";
  /** With its sign: colour alone would not say which way it went. */
  text: string;
  /** The same in words, where the text has a sign. */
  spoken?: string;
}

export interface StatTileProps {
  label: string;
  /** The figure as she reads it. Without it the place is held. */
  value?: string;
  /** Against the time before. Pending holds its place until it comes with the figure. */
  change?: StatChange | "pending";
  /** What the figure counts, or leaves out. */
  note?: string;
}

const tones: Record<StatChange["trend"], string> = {
  up: "text-success",
  down: "text-danger",
  none: "text-ink-muted",
};

/** One figure of a period. Several stand side by side in a `<dl>`, which has a name of its own. */
export function StatTile({ label, value, change, note }: StatTileProps) {
  return (
    <div className="grid content-start gap-1 rounded-lg border border-line bg-surface-raised p-5">
      <dt className="text-label text-ink-muted">{label}</dt>
      <dd className="font-display text-heading-2 text-ink-heading tabular-nums xl:text-heading-3">
        {value ?? <Skeleton className="h-[1lh] w-28 max-w-full" />}
      </dd>
      {change === "pending" && (
        <dd className="text-body-sm">
          <Skeleton className="h-[1lh] w-36 max-w-full" />
        </dd>
      )}
      {change && change !== "pending" && (
        <dd data-trend={change.trend} className={cx("text-body-sm", tones[change.trend])}>
          <span aria-hidden={change.spoken ? true : undefined}>{change.text}</span>
          {change.spoken && <span className="sr-only">{change.spoken}</span>}
        </dd>
      )}
      {note && <dd className="text-body-sm text-ink-muted">{note}</dd>}
    </div>
  );
}
