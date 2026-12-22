export interface SizeGuideTableProps {
  title: string;
  columns: readonly string[];
  rows: readonly (readonly string[])[];
}

export function SizeGuideTable({ title, columns, rows }: SizeGuideTableProps) {
  return (
    <div
      className="max-w-full overflow-x-auto rounded-sm border border-line"
      role="region"
      aria-label={title}
      tabIndex={0}
    >
      <table className="w-full border-separate border-spacing-0 text-start text-body-sm text-ink">
        <caption className="sr-only">{title}</caption>
        <thead className="bg-surface-sunken text-ink-heading">
          <tr>
            {columns.map((label, index) => (
              <th
                key={index}
                scope="col"
                className={`border-b border-line px-4 py-3 text-start whitespace-nowrap ${index === 0 ? "sticky start-0 bg-surface-sunken" : ""}`}
              >
                {label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map(([size, ...measurements], row) => (
            <tr key={row} className="bg-surface-raised [&:not(:last-child)>*]:border-b">
              <th
                scope="row"
                className="sticky start-0 border-line bg-surface-raised px-4 py-3 text-start font-medium whitespace-nowrap"
              >
                <bdi>{size}</bdi>
              </th>
              {measurements.map((value, index) => (
                <td key={index} className="border-line px-4 py-3 text-start whitespace-nowrap">
                  <bdi>{value}</bdi>
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
