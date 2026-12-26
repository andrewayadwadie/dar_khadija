import { cx } from "../cx";

export interface Bar {
  id: string;
  /** What it is about, such as a day. */
  label: string;
  /** Zero or more. */
  value: number;
  /** The value as she reads it. */
  text: string;
  /** A second number on top of the first, for a chart with three columns. */
  stacked?: {
    value: number;
    text: string;
    /** Both together as she reads them, for the highest bar. */
    total: string;
  };
  /** Shown when she points at it, instead of the label and the text. */
  hint?: string;
}

export interface BarChartProps {
  /** Read out as the table's name. */
  label: string;
  /** What a bar and its values are, for the table's head. With a second value also the words of the legend. */
  columns: readonly [string, string] | readonly [string, string, string];
  /** In the order of time. */
  bars: readonly Bar[];
  /** Shown instead when every value is zero. */
  empty: string;
}

/** The second number. Its pale pink alone would hardly show on a white card. */
const outlined = "border border-accent-text bg-accent-soft";

const sumOf = ({ value, stacked }: Bar) => value + (stacked?.value ?? 0);

/**
 * One row of bars over time. It starts where reading starts, so in Arabic from the right. The numbers are
 * also a table that only screen readers get, and pointing at a bar shows its own.
 */
export function BarChart({ label, columns, bars, empty }: BarChartProps) {
  const [first, ...later] = bars;
  const last = later.at(-1);
  const highest = bars.reduce<Bar | undefined>(
    (most, bar) => (sumOf(bar) > (most ? sumOf(most) : 0) ? bar : most),
    undefined,
  );
  if (!first || !highest) return <p className="text-body text-ink-muted">{empty}</p>;

  const [, name, second] = columns;
  const share = (value: number) => ({ blockSize: `${(value / sumOf(highest)) * 100}%` });
  return (
    // The hidden table is placed absolutely: it must not reach outside the chart.
    <div className="relative">
      <div aria-hidden data-chart className="grid gap-1.5 text-caption text-ink-muted">
        {second && (
          <div data-legend className="mb-1 flex flex-wrap gap-x-5 gap-y-1 text-body-sm text-ink">
            <Entry name={name} className="bg-secondary" />
            <Entry name={second} className={outlined} />
          </div>
        )}
        <p className="border-b border-dashed border-line pb-1 tabular-nums">
          {highest.stacked?.total ?? highest.text}
        </p>
        <div data-bars className="flex h-40 border-b border-line">
          {bars.map(({ id, label: about, value, text, stacked, hint }) => (
            <div
              key={id}
              title={hint ?? `${about}: ${text}`}
              className="flex min-w-0 flex-1 flex-col justify-end px-px hover:bg-surface-sunken"
            >
              {stacked && stacked.value > 0 && (
                <span
                  data-stacked
                  style={share(stacked.value)}
                  className={cx("mx-auto w-full max-w-10 rounded-t-xs", outlined)}
                />
              )}
              <span
                data-bar
                style={share(value)}
                className={cx(
                  "mx-auto w-full max-w-10 bg-secondary",
                  !(stacked && stacked.value > 0) && "rounded-t-xs",
                )}
              />
            </div>
          ))}
        </div>
        <div className="flex justify-between gap-4">
          <span>{first.label}</span>
          {last && <span>{last.label}</span>}
        </div>
      </div>
      <div className="sr-only">
        <table>
          <caption>{label}</caption>
          <thead>
            <tr>
              {columns.map((column) => (
                <th key={column} scope="col">
                  {column}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {bars.map(({ id, label: about, text, stacked }) => (
              <tr key={id}>
                <th scope="row">{about}</th>
                <td>{text}</td>
                {second && <td>{stacked?.text}</td>}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function Entry({ name, className }: { name: string; className: string }) {
  return (
    <span className="flex items-center gap-2">
      <span className={cx("size-3 flex-none rounded-xs", className)} />
      {name}
    </span>
  );
}
