/**
 * The names under which data from the API is kept. The API sends them when an admin changes something, so
 * they must be the same as CacheTags.cs.
 */
export const pageKeys = ["about", "returns", "delivery", "privacy", "terms"] as const;

export type PageKey = (typeof pageKeys)[number];

/** The pages under /policies. */
export const policyKeys = ["returns", "delivery", "privacy", "terms"] as const;

export const isPolicyKey = (key: string): key is (typeof policyKeys)[number] =>
  (policyKeys as readonly string[]).includes(key);

/** Its address, after the language. */
export const pagePath = (key: PageKey) => (key === "about" ? "/about" : `/policies/${key}`);

export type Tag =
  | "settings"
  | "home"
  | "catalog"
  | "best-sellers"
  | "reviews"
  | `content:${PageKey}`
  | `category:${number}`
  | `product:${number}`;

const tags: ReadonlySet<string> = new Set<Tag>([
  "settings",
  "home",
  "catalog",
  "best-sellers",
  "reviews",
  ...pageKeys.map((key) => `content:${key}` as const),
]);

/** One category or product, by its id: a whole number from 1, without leading zeros. */
const oneItem = /^(category|product):[1-9][0-9]{0,9}$/;

export const isTag = (value: unknown): value is Tag =>
  typeof value === "string" && (tags.has(value) || oneItem.test(value));
