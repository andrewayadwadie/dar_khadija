/** A one-based page in the address. Invalid values open the first page. */
export function pageNumber(params: Pick<URLSearchParams, "get">) {
  const value = params.get("page");
  return value && /^[1-9]\d{0,8}$/.test(value) ? Number(value) : 1;
}
