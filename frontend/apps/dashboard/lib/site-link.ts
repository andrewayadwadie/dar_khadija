/**
 * Where a button or the announcement bar may lead, as the API checks it: a path in the store that cannot be
 * read as another site (not //host or /\host), or a full https address without a user name.
 */
export function isSiteLink(value: string): boolean {
  if (/[\s\\]/.test(value)) return false;
  if (value.startsWith("/")) return !value.startsWith("//");
  try {
    const address = new URL(value);
    return address.protocol === "https:" && address.hostname !== "" && address.username === "";
  } catch {
    return false;
  }
}
