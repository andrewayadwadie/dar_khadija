export interface Bar {
  id: string;
  /** What it is about, such as a day. */
  label: string;
  /** Zero or more. */
  value: number;
  /** The value as she reads it. */
  text: string;
}

export interface BarChartProps {
  /** Read out as the table's name. */
  label: string;
  /** What a bar and its value are, for the table's head. */
  columns: readonly [string, string];
  /** In the order of time. */
  bars: readonly Bar[];
  /** Shown instead when every value is zero. */
  empty: string;
}

/**
 * One row of bars over time. It starts where reading starts, so in Arabic from the right. The numbers are
 * also a table that only screen readers get, and pointing at a bar shows its own.
 */
export function BarChart({ label, columns, bars, empty }: BarChartProps) {
  const [first, ...later] = bars;
  const last = later.at(-1);
  const highest = bars.reduce<Bar | undefined>(
    (most, bar) => (bar.value > (most?.value ?? 0) ? bar : most),
    undefined,
  );
  if (!first || !highest) return <p className="text-body text-ink-muted">{empty}</p>;

  return (
    // The hidden table is placed absolutely: it must not reach outside the chart.
    <div className="relative">
      <div aria-hidden data-chart className="grid gap-1.5 text-caption text-ink-muted">
        <p className="border-b border-dashed border-line pb-1 tabular-nums">{highest.text}</p>
        <div data-bars className="flex h-40 border-b border-line">
          {bars.map(({ id, label: name, value, text }) => (
            <div
              key={id}
              title={`${name}: ${text}`}
              className="flex min-w-0 flex-1 items-end px-px hover:bg-surface-sunken"
            >
              <span
                data-bar
                style={{ blockSize: `${(value / highest.value) * 100}%` }}
                className="mx-auto w-full max-w-10 rounded-t-xs bg-secondary"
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
            {bars.map(({ id, label: name, text }) => (
              <tr key={id}>
                <th scope="row">{name}</th>
                <td>{text}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
