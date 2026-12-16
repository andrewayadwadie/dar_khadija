/**
 * The names under which data from the API is kept. The API sends them when an admin changes something, so
 * they must be the same as CacheTags.cs.
 */
export const pageKeys = ["about", "returns", "delivery", "privacy", "terms"] as const;

export type PageKey = (typeof pageKeys)[number];

export type Tag = "settings" | "home" | `content:${PageKey}`;

const tags: ReadonlySet<string> = new Set<Tag>([
  "settings",
  "home",
  ...pageKeys.map((key) => `content:${key}` as const),
]);

export const isTag = (value: unknown): value is Tag => typeof value === "string" && tags.has(value);
