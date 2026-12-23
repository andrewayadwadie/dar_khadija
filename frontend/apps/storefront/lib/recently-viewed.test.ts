import { beforeEach, expect, it, vi } from "vitest";
import {
  clearRecentlyViewed,
  parseRecentlyViewed,
  RECENTLY_VIEWED_KEY,
  RECENTLY_VIEWED_LIMIT,
  recordRecentlyViewed,
  rememberViewed,
  subscribeRecentlyViewed,
} from "./recently-viewed";

beforeEach(() => localStorage.clear());

it("puts the newest product first and keeps each product once", () => {
  expect(rememberViewed([3, 2, 1], 2)).toEqual([2, 3, 1]);
  expect(rememberViewed([], 7)).toEqual([7]);
});

it("keeps only the last twelve products", () => {
  const twelve = Array.from({ length: RECENTLY_VIEWED_LIMIT }, (_, index) => index + 1);
  const next = rememberViewed(twelve, 40);
  expect(next).toHaveLength(RECENTLY_VIEWED_LIMIT);
  expect(next[0]).toBe(40);
  expect(next).not.toContain(12);
});

it("ignores stored data it did not write", () => {
  for (const raw of [null, "", "not json", "{}", '"5"', "5", '{"ids":[1,2]}', "null"]) {
    expect(parseRecentlyViewed(raw)).toEqual([]);
  }
  expect(parseRecentlyViewed('[4, "5", 0, -2, 1.5, 4, null, 9007199254740993, 6]')).toEqual([4, 6]);
  const many = JSON.stringify(Array.from({ length: 40 }, (_, index) => index + 1));
  expect(parseRecentlyViewed(many)).toHaveLength(RECENTLY_VIEWED_LIMIT);
});

it("records the product on the page and answers the others, newest first", () => {
  expect(recordRecentlyViewed(1)).toEqual([]);
  expect(recordRecentlyViewed(2)).toEqual([1]);
  expect(recordRecentlyViewed(3)).toEqual([2, 1]);
  // Opening an earlier product again moves it to the front and leaves it out of its own row.
  expect(recordRecentlyViewed(1)).toEqual([3, 2]);
  expect(JSON.parse(localStorage.getItem(RECENTLY_VIEWED_KEY) ?? "")).toEqual([1, 3, 2]);
});

it("starts over when the stored list is broken", () => {
  localStorage.setItem(RECENTLY_VIEWED_KEY, "{broken");
  expect(recordRecentlyViewed(8)).toEqual([]);
  expect(localStorage.getItem(RECENTLY_VIEWED_KEY)).toBe("[8]");
});

it("still answers when the browser refuses to store", () => {
  const storage = {
    getItem: () => "[5]",
    setItem: () => {
      throw new DOMException("full", "QuotaExceededError");
    },
  } as unknown as Storage;
  expect(recordRecentlyViewed(6, storage)).toEqual([5]);
});

it("forgets them, and says so to the page", () => {
  recordRecentlyViewed(1);
  const listener = vi.fn();
  const stop = subscribeRecentlyViewed(listener);
  clearRecentlyViewed();
  stop();
  expect(localStorage.getItem(RECENTLY_VIEWED_KEY)).toBeNull();
  expect(listener).toHaveBeenCalledOnce();
});
