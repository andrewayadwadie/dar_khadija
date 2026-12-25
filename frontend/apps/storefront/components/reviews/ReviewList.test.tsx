import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import { NuqsTestingAdapter, type UrlUpdateEvent } from "nuqs/adapters/testing";
import type { ComponentProps } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import ar from "../../../../packages/i18n/src/messages/ar.json";
import { readStars, reviewsPath } from "@/lib/reviews";
import { ReviewCard } from "./ReviewCard";
import { ReviewList } from "./ReviewList";
import { StarFilter } from "./StarFilter";
import { reviewOf } from "./testing";

const texts = ar.storefront.reviews;

/** Page `page` of a list of `total`, twelve a page: the ids count on from the earlier pages. */
const pageOf = (page: number, total: number) => ({
  items: Array.from({ length: Math.max(0, Math.min(12, total - (page - 1) * 12)) }, (_, index) =>
    reviewOf((page - 1) * 12 + index + 1),
  ),
  page,
  pageSize: 12,
  total,
  rating: { average: 4.5, count: total },
});

const pageAsked = (request: Request) => Number(new URL(request.url).searchParams.get("page"));

let network: ReturnType<typeof vi.fn<(request: Request) => Promise<Response>>>;
let updates: UrlUpdateEvent[];

beforeEach(() => {
  updates = [];
  network = vi.fn(async (request: Request) => Response.json(pageOf(pageAsked(request), 13)));
  vi.stubGlobal("fetch", network);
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

/** What the server drew for `?page={shown}`: every page up to it, or past the fifth only that one. */
function show(props: Partial<ComponentProps<typeof ReviewList>> = {}) {
  const { shown = 1, total = 13 } = props;
  const pages = shown > 5 ? [shown] : Array.from({ length: shown }, (_, index) => index + 1);
  render(
    <NextIntlClientProvider locale="ar" messages={ar} timeZone="Africa/Cairo">
      <QueryClientProvider
        client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
      >
        <NuqsTestingAdapter
          searchParams={shown > 1 ? { page: String(shown) } : {}}
          onUrlUpdate={(event) => updates.push(event)}
        >
          <ReviewList locale="ar" total={total} shown={shown} {...props}>
            {pages
              .flatMap((page) => pageOf(page, total).items)
              .map((review) => (
                <li key={review.id}>
                  <ReviewCard review={review} locale="ar" />
                </li>
              ))}
          </ReviewList>
        </NuqsTestingAdapter>
      </QueryClientProvider>
    </NextIntlClientProvider>,
  );
  return userEvent.setup();
}

const list = () => screen.getByRole("list", { name: texts.title });
const cards = () => within(list()).getAllByRole("listitem");
const more = () => screen.getByRole("link", { name: texts.more });

describe("ReviewList", () => {
  it("has a link to the next page that keeps the filter, so it works before the page's code runs", () => {
    show({ stars: 5 });
    expect(more()).toHaveAttribute("href", "/ar/reviews?stars=5&page=2");
  });

  it("adds the next twelve in place, puts the page in the address and moves the focus on", async () => {
    const user = show({ stars: 4 });
    expect(cards()).toHaveLength(12);
    await user.click(more());

    await waitFor(() => expect(cards()).toHaveLength(13));
    const [request] = network.mock.calls[0] ?? [];
    expect(new URL(request?.url ?? "").pathname).toBe("/api/v1/reviews");
    expect(new URL(request?.url ?? "").search).toBe("?lang=ar&stars=4&page=2");
    await waitFor(() => expect(updates.at(-1)?.queryString).toBe("?page=2"));
    expect(updates.at(-1)?.options.history).toBe("replace");
    expect(document.activeElement).toBe(within(cards()[12] as HTMLElement).getByRole("link"));
    expect(screen.queryByRole("link", { name: texts.more })).toBeNull();
  });

  it("holds the place of the next cards until they are there", async () => {
    let release = () => {};
    network.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          release = () => resolve(Response.json(pageOf(2, 13)));
        }),
    );
    const user = show();
    await user.click(more());

    const waiting = () => list().querySelectorAll("li[data-card][aria-hidden]");
    await waitFor(() => expect(waiting()).toHaveLength(1));
    expect(screen.getByText(texts.moreLoading)).toBeInTheDocument();
    release();
    await waitFor(() => expect(cards()).toHaveLength(13));
    expect(waiting()).toHaveLength(0);
  });

  it("says when more could not be loaded, and tries again on the next press", async () => {
    network.mockResolvedValueOnce(
      Response.json({ status: 503, title: "", code: "UNAVAILABLE" }, { status: 503 }),
    );
    const user = show();
    await user.click(more());
    expect(await screen.findByRole("alert")).toHaveTextContent(texts.moreFailed);
    expect(cards()).toHaveLength(12);

    await user.click(more());
    await waitFor(() => expect(cards()).toHaveLength(13));
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("goes on from a far page that the server drew alone", async () => {
    network.mockImplementation(async (request) =>
      Response.json(pageOf(pageAsked(request), 12 * 9)),
    );
    const user = show({ shown: 7, total: 12 * 9 });
    expect(cards()).toHaveLength(12);
    expect(network).not.toHaveBeenCalled();
    expect(more()).toHaveAttribute("href", "/ar/reviews?page=8");
    await user.click(more());
    await waitFor(() => expect(cards()).toHaveLength(24));
    expect(more()).toHaveAttribute("href", "/ar/reviews?page=9");
  });
});

describe("StarFilter", () => {
  it("is a link for each number of stars, with the one that is on marked", () => {
    const { all } = texts;
    const { "1": one, "2": two, "3": three, "4": four, "5": five } = ar.storefront.rate.stars;
    render(
      <StarFilter
        locale="ar"
        current={4}
        label={texts.filter}
        names={{ all, 1: one, 2: two, 3: three, 4: four, 5: five }}
      />,
    );
    const links = within(screen.getByRole("navigation", { name: texts.filter })).getAllByRole(
      "link",
    );
    expect(links.map((link) => [link.textContent, link.getAttribute("href")])).toEqual([
      ["الكل", "/ar/reviews"],
      ["٥ نجوم", "/ar/reviews?stars=5"],
      ["٤ نجوم", "/ar/reviews?stars=4"],
      ["٣ نجوم", "/ar/reviews?stars=3"],
      ["نجمتان", "/ar/reviews?stars=2"],
      ["نجمة واحدة", "/ar/reviews?stars=1"],
    ]);
    expect(links.filter((link) => link.hasAttribute("aria-current"))).toEqual([links[2]]);
  });

  it("reads only 1 to 5 from the address", () => {
    expect(["1", "5"].map(readStars)).toEqual([1, 5]);
    expect([undefined, "", "0", "6", "05", "5.0", ["5", "4"]].map(readStars)).toEqual(
      Array.from({ length: 7 }),
    );
    expect(reviewsPath("en")).toBe("/en/reviews");
  });
});
