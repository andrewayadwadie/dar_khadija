import type { components } from "@dar-khadija/api-client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import { NuqsTestingAdapter, type UrlUpdateEvent } from "nuqs/adapters/testing";
import type { ComponentProps } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import ar from "../../../../packages/i18n/src/messages/ar.json";
import { ShopProvider } from "@/lib/shop/ShopProvider";
import { LoadMore } from "./LoadMore";

type Product = components["schemas"]["ProductCardView"];

const product = (id: number): Product => ({
  id,
  slug: `abaya-${id}`,
  name: `عباية ${id}`,
  categoryName: "عبايات",
  price: 900,
  compareAtPrice: null,
  discountPercent: null,
  images: [],
  colors: [],
  moreColors: 0,
  ratingAverage: 0,
  ratingCount: 0,
  badges: [],
  inStock: true,
  hasVariants: false,
  lowStockLeft: null,
  defaultVariantId: null,
});

/** Page `page` of a list of `total`: the ids count on from the earlier pages. */
const pageOf = (page: number, total: number) => ({
  items: Array.from({ length: Math.min(24, total - (page - 1) * 24) }, (_, index) =>
    product((page - 1) * 24 + index + 1),
  ),
  page,
  pageSize: 24,
  total,
});

const answer = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": status < 400 ? "application/json" : "application/problem+json" },
  });

let network: ReturnType<typeof vi.fn<(request: Request) => Promise<Response>>>;
let updates: UrlUpdateEvent[];

beforeEach(() => {
  updates = [];
  network = vi.fn(async (request: Request) => {
    const url = new URL(request.url);
    return answer(pageOf(Number(url.searchParams.get("page")), 50));
  });
  vi.stubGlobal("fetch", async (request: Request) =>
    // Her own lists, which the hearts ask for; `network` counts the listing's pages.
    request.url.endsWith("/shopper")
      ? Response.json({ favorites: [], cart: [] })
      : network(request),
  );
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

/** What the server drew: `shown` pages of cards as plain list items, at `?page={requested}`. */
function show({
  requested,
  ...props
}: Partial<ComponentProps<typeof LoadMore>> & { requested?: number } = {}) {
  const shown = props.shown ?? 1;
  const total = props.total ?? 50;
  const page = requested ?? shown;
  const items = Array.from({ length: Math.min(shown * 24, total) }, (_, index) => (
    <li key={index}>
      <a href={`/ar/p/abaya-${index + 1}`}>{`عباية ${index + 1}`}</a>
    </li>
  ));
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <NextIntlClientProvider locale="ar" messages={ar} timeZone="Africa/Cairo">
      <QueryClientProvider client={client}>
        <ShopProvider>
          <NuqsTestingAdapter
            searchParams={page > 1 ? { page: String(page) } : {}}
            onUrlUpdate={(event) => updates.push(event)}
          >
            <LoadMore
              locale="ar"
              query={{ category: "abayas" }}
              path="/ar/c/abayas"
              total={total}
              shown={shown}
              label="القطع"
              {...props}
            >
              {items}
            </LoadMore>
          </NuqsTestingAdapter>
        </ShopProvider>
      </QueryClientProvider>
    </NextIntlClientProvider>,
  );
  return userEvent.setup();
}

const grid = () => screen.getByRole("list", { name: "القطع" });
const more = () => screen.getByRole("link", { name: "عرض المزيد" });

describe("LoadMore", () => {
  it("is a real link to the next page, so it works before the page's code runs", () => {
    show();
    expect(more()).toHaveAttribute("href", "/ar/c/abayas?page=2");
  });

  it("keeps the rest of the address in the link", () => {
    show({ params: { sort: "newest" } });
    expect(more()).toHaveAttribute("href", "/ar/c/abayas?sort=newest&page=2");
  });

  it("appends the next page of the same list and puts the page in the address by replace", async () => {
    const user = show();
    await user.click(more());

    await waitFor(() => expect(within(grid()).getAllByRole("listitem")).toHaveLength(48));
    expect(within(grid()).getAllByRole("link", { name: "عباية 25" })).not.toHaveLength(0);
    const [request] = network.mock.calls[0] ?? [];
    expect(new URL(request?.url ?? "").pathname).toBe("/api/v1/products");
    expect(new URL(request?.url ?? "").search).toBe("?lang=ar&category=abayas&page=2&pageSize=24");
    await waitFor(() => expect(updates.at(-1)?.queryString).toBe("?page=2"));
    expect(updates.at(-1)?.options.history).toBe("replace");
    expect(updates.at(-1)?.options.scroll).toBe(false);
    expect(more()).toHaveAttribute("href", "/ar/c/abayas?page=3");
  });

  it("shows that it is busy and asks only once while a page is on its way", async () => {
    let release = () => {};
    network.mockImplementationOnce(
      (request) =>
        new Promise((resolve) => {
          release = () =>
            resolve(answer(pageOf(Number(new URL(request.url).searchParams.get("page")), 50)));
        }),
    );
    const user = show();
    await user.click(more());

    await waitFor(() => expect(more()).toHaveAttribute("aria-busy", "true"));
    await user.click(more());
    expect(network).toHaveBeenCalledTimes(1);
    release();
    await waitFor(() => expect(more()).not.toHaveAttribute("aria-busy"));
    expect(within(grid()).getAllByRole("listitem")).toHaveLength(48);
  });

  it("holds the next page's place with placeholder cards until it is drawn, so nothing moves later", async () => {
    let release = () => {};
    network.mockImplementationOnce(
      (request) =>
        new Promise((resolve) => {
          release = () =>
            resolve(answer(pageOf(Number(new URL(request.url).searchParams.get("page")), 30)));
        }),
    );
    const user = show({ shown: 1, total: 30 });
    const placeholders = () => grid().querySelectorAll("li[data-card][aria-hidden]");
    expect(placeholders()).toHaveLength(0);
    await user.click(more());

    // Only as many as the next page holds: 30 products, 24 already drawn.
    await waitFor(() => expect(placeholders()).toHaveLength(6));
    expect(within(grid()).getAllByRole("listitem")).toHaveLength(24);
    release();
    await waitFor(() => expect(within(grid()).getAllByRole("listitem")).toHaveLength(30));
    expect(placeholders()).toHaveLength(0);
  });

  it("drops the placeholders when the page could not be loaded", async () => {
    network.mockResolvedValueOnce(
      answer({ status: 503, title: "Unavailable", code: "UNAVAILABLE" }, 503),
    );
    const user = show();
    await user.click(more());

    await screen.findByRole("alert");
    expect(grid().querySelectorAll("li[data-card][aria-hidden]")).toHaveLength(0);
  });

  it("moves the focus to the first new card", async () => {
    const user = show();
    await user.click(more());

    await waitFor(() =>
      expect(document.activeElement).toBe(
        within(within(grid()).getAllByRole("listitem")[24] as HTMLElement).getAllByRole("link")[0],
      ),
    );
  });

  it("goes away on the last page", async () => {
    const user = show({ shown: 2 });
    expect(within(grid()).getAllByRole("listitem")).toHaveLength(48);
    await user.click(more());

    await waitFor(() => expect(within(grid()).getAllByRole("listitem")).toHaveLength(50));
    expect(screen.queryByRole("link", { name: "عرض المزيد" })).toBeNull();
  });

  it("is not there when one page holds the whole list", () => {
    show({ total: 20 });
    expect(screen.queryByRole("link", { name: "عرض المزيد" })).toBeNull();
  });

  it("says when a page could not be loaded and tries again on the next press", async () => {
    network.mockResolvedValueOnce(
      answer({ status: 503, title: "Unavailable", code: "UNAVAILABLE" }, 503),
    );
    const user = show();
    await user.click(more());

    expect(await screen.findByRole("alert")).toHaveTextContent(ar.storefront.listing.moreFailed);
    expect(within(grid()).getAllByRole("listitem")).toHaveLength(24);
    expect(updates).toHaveLength(0);

    await user.click(more());
    await waitFor(() => expect(within(grid()).getAllByRole("listitem")).toHaveLength(48));
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("loads in the browser the pages past those the server drew", async () => {
    network.mockImplementation(async (request) =>
      answer(pageOf(Number(new URL(request.url).searchParams.get("page")), 200)),
    );
    show({ shown: 5, requested: 7, total: 200 });

    await waitFor(() => expect(within(grid()).getAllByRole("listitem")).toHaveLength(7 * 24));
    const pages = network.mock.calls.map(([request]) =>
      new URL(request.url).searchParams.get("page"),
    );
    expect(pages).toEqual(["6", "7"]);
    expect(more()).toHaveAttribute("href", "/ar/c/abayas?page=8");
    // The address already says page 7.
    expect(updates).toHaveLength(0);
  });
});
