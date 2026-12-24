/** Each table of the report has its own page in the address. */
export const PAGE_SIZE = 24;
const names = { uses: "page", codes: "codes" } as const;
type Table = keyof typeof names;

export function pageOf(params: Pick<URLSearchParams, "get">, table: Table) {
  const page = params.get(names[table]) ?? "";
  return /^[1-9]\d{0,8}$/.test(page) ? Number(page) : 1;
}

/** The address with another page of one table; the other one stays where it is. */
export function pagePath(path: string, params: URLSearchParams, table: Table, page: number) {
  const next = new URLSearchParams(params);
  if (page > 1) next.set(names[table], String(page));
  else next.delete(names[table]);
  return next.size > 0 ? `${path}?${next}` : path;
}
