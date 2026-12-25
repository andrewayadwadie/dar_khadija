import { screen, waitFor, within } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import type { MyReview } from "@/lib/useMyReviews";
import { accountPage, press } from "../account/accountPage";
import { MyReviewList } from "./MyReviewList";

const LIST = "GET /api/v1/me/reviews";
const reviewOf = (
  id: number,
  review: Partial<MyReview["review"]> = {},
  product: Partial<MyReview["product"]> = {},
): MyReview => ({
  product: {
    id,
    name: `Abaya ${id}`,
    imageUrl: "https://cdn.test/a.webp",
    slug: `abaya-${id}`,
    ...product,
  },
  review: {
    rating: 4,
    comment: "Soft fabric",
    status: "PENDING",
    name: "Sara M.",
    sentAt: "2026-12-23T22:30:00Z",
    isVerified: false,
    ...review,
  },
});
const pageOf = (items: MyReview[], page = 1, total = items.length) => ({
  items,
  page,
  pageSize: 10,
  total,
});

let page: ReturnType<typeof accountPage>;
beforeEach(() => {
  page = accountPage();
  // jsdom has the element, but not its methods.
  HTMLDialogElement.prototype.showModal = vi.fn(function (this: HTMLDialogElement) {
    this.open = true;
  });
  HTMLDialogElement.prototype.close = vi.fn(function (this: HTMLDialogElement) {
    this.open = false;
  });
  vi.stubGlobal("matchMedia", () => ({
    matches: false,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
});
const open = (locale: "ar" | "en" = "en") => page.open(<MyReviewList locale={locale} />, locale);
const cards = () => screen.getAllByRole("listitem");
const nameOf = (id: number) => screen.findByRole("heading", { name: `Abaya ${id}` });

it("says what became of each review, and nothing about stars without a comment", async () => {
  page.reply(
    pageOf([
      reviewOf(1),
      reviewOf(2, { status: "PUBLISHED" }),
      reviewOf(3, { status: "NOT_PUBLISHED" }),
      reviewOf(4, { status: "COUNTED", comment: null, rating: 5 }),
    ]),
  );
  open();
  await nameOf(1);
  const [pending, published, declined, stars] = cards();
  expect(pending).toHaveTextContent("Under review");
  // Half past midnight in Cairo is already the next day.
  expect(pending).toHaveTextContent("Sent on 24 December 2026");
  expect(within(pending as HTMLElement).getByRole("img", { name: "4 out of 5" })).toBeVisible();
  expect(published).toHaveTextContent("Published");
  expect(declined).toHaveTextContent("Not published");
  expect(within(stars as HTMLElement).getByRole("img", { name: "5 out of 5" })).toBeVisible();
  expect(stars).not.toHaveTextContent(/ublished|review$/);
  expect(screen.getByRole("link", { name: "Abaya 1" })).toHaveAttribute("href", "/en/p/abaya-1");
  expect(screen.getByRole("link", { name: "Change your rating of Abaya 1" })).toHaveAttribute(
    "href",
    "/en/p/abaya-1#rate",
  );
});

it("keeps a review whose product left the shop, without a link, and lets her delete it", async () => {
  page.reply(pageOf([reviewOf(1, {}, { slug: null, imageUrl: null })]));
  open();
  await nameOf(1);
  expect(screen.getByText("This product is no longer in the shop.")).toBeInTheDocument();
  expect(screen.queryByRole("link")).toBeNull();
  expect(screen.getByRole("button", { name: "Delete your review of Abaya 1" })).toBeEnabled();
});

it("asks before it deletes, then moves the focus to the neighbour", async () => {
  page.reply(pageOf([reviewOf(1), reviewOf(2), reviewOf(3)]));
  open();
  await nameOf(2);
  await press("Delete your review of Abaya 2");
  expect(screen.getByText(/Do you want to delete your review/)).toBeInTheDocument();
  expect(page.network).toHaveBeenCalledTimes(1);

  page.always("DELETE /api/v1/products/2/my-review", null);
  page.always(LIST, pageOf([reviewOf(1), reviewOf(3)]));
  await press("Delete review");

  await waitFor(() => expect(cards()).toHaveLength(2));
  await waitFor(async () => expect(await nameOf(3)).toHaveFocus());
  expect(screen.getByText("Your review was deleted")).toBeInTheDocument();

  // The last one in the list has only the one before it.
  page.always("DELETE /api/v1/products/3/my-review", null);
  page.always(LIST, pageOf([reviewOf(1)]));
  await press("Delete your review of Abaya 3");
  await press("Delete review");
  await waitFor(async () => expect(await nameOf(1)).toHaveFocus());
});

it("offers the shop after the last one, and takes the focus there", async () => {
  page.reply(pageOf([reviewOf(1)]));
  open();
  await nameOf(1);
  page.always("DELETE /api/v1/products/1/my-review", null);
  page.always(LIST, pageOf([]));
  await press("Delete your review of Abaya 1");
  await press("Delete review");

  expect(await screen.findByRole("heading", { name: "No reviews yet" })).toBeInTheDocument();
  const way = screen.getByRole("link", { name: "See what’s new" });
  expect(way).toHaveAttribute("href", "/en/new");
  await waitFor(() => expect(way).toHaveFocus());
});

it("says when it could not be deleted, and keeps it", async () => {
  page.reply(pageOf([reviewOf(1)]));
  open();
  await nameOf(1);
  await press("Delete your review of Abaya 1");
  page.refuse(500, { code: "SERVER_ERROR" });
  await press("Delete review");
  expect(await screen.findByText(/We couldn’t delete the review/)).toBeInTheDocument();
  await press("Cancel");
  expect(cards()).toHaveLength(1);
});

it("loads the next page on a press and moves the focus to its first review", async () => {
  const first = Array.from({ length: 10 }, (_, index) => reviewOf(20 - index));
  page.reply(pageOf(first, 1, 11));
  open();
  await nameOf(20);
  page.reply(pageOf([reviewOf(3)], 2, 11));
  await press("Load more reviews");

  await waitFor(async () => expect(await nameOf(3)).toHaveFocus());
  expect(cards()).toHaveLength(11);
  expect(screen.queryByRole("button", { name: "Load more reviews" })).toBeNull();
});

it("says when the reviews cannot be read, and tries again", async () => {
  page.refuse(400, { code: "VALIDATION_FAILED" });
  open();
  expect(await screen.findByText(/We couldn’t load your reviews/)).toBeInTheDocument();
  page.reply(pageOf([]));
  await press("Try again");
  expect(await screen.findByRole("heading", { name: "No reviews yet" })).toBeInTheDocument();
});
