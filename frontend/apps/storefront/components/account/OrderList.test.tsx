import { screen, waitFor, within } from "@testing-library/react";
import { beforeEach, expect, it } from "vitest";
import { accountPage, press } from "./accountPage";
import { OrderList } from "./OrderList";

const LIST = "GET /api/v1/me/orders";
const orderOf = (index: number, more: object = {}) => ({
  orderNumber: `DK-261223-${String(index).padStart(4, "0")}`,
  status: "Pending",
  placedAt: "2026-12-23T22:30:00Z",
  total: 1250,
  itemsCount: 3,
  images: ["https://cdn.test/a.webp", "https://cdn.test/b.webp"],
  ...more,
});
const pageOf = (items: object[], page = 1, total = items.length) => ({
  items,
  page,
  pageSize: 10,
  total,
});

let page: ReturnType<typeof accountPage>;
beforeEach(() => {
  page = accountPage();
});
const open = (locale: "ar" | "en" = "en") => page.open(<OrderList locale={locale} />, locale);
const cards = () => screen.getAllByRole("listitem");

it("shows each order with its number, day, status, pieces and total", async () => {
  page.reply(
    pageOf([
      orderOf(7),
      orderOf(6, { status: "Shipped" }),
      orderOf(5, { status: "Cancelled", itemsCount: 1, images: [] }),
    ]),
  );
  open();

  const link = await screen.findByRole("link", { name: /DK-261223-0007/ });
  expect(link).toHaveAttribute("href", "/en/account/orders/DK-261223-0007");
  expect(screen.getByText("DK-261223-0007")).toHaveAttribute("dir", "ltr");
  const [first, second, third] = cards();
  // Half past midnight in Cairo is already the next day.
  expect(first).toHaveTextContent("Ordered on 24 December 2026");
  expect(first).toHaveTextContent("Pending");
  expect(first).toHaveTextContent("3 pieces");
  expect(first).toHaveTextContent("1,250 EGP");
  expect(first?.querySelectorAll("img")).toHaveLength(2);
  expect(second).toHaveTextContent("Out for delivery");
  expect(third).toHaveTextContent("Cancelled");
  expect(third).toHaveTextContent("1 piece");
  expect(screen.queryByRole("button", { name: "Load more orders" })).toBeNull();
});

it("keeps a row of pictures short, and says how many more there are", async () => {
  page.reply(
    pageOf([
      orderOf(1, {
        images: ["a", "b", "c", "d", "e", "f"].map((name) => `https://cdn.test/${name}.webp`),
      }),
    ]),
  );
  open();
  await screen.findByRole("link", { name: /0001/ });
  const [card] = cards();
  expect(card?.querySelectorAll("img")).toHaveLength(3);
  expect(within(card as HTMLElement).getByText("+3")).toBeVisible();
});

it("loads the next page on a press and moves the focus to its first order", async () => {
  page.reply(
    pageOf(
      Array.from({ length: 10 }, (_, index) => orderOf(20 - index)),
      1,
      11,
    ),
  );
  open();
  await screen.findByRole("link", { name: /0020/ });

  page.reply(pageOf([orderOf(3)], 2, 11));
  await press("Load more orders");

  const added = await screen.findByRole("link", { name: /0003/ });
  await waitFor(() => expect(added).toHaveFocus());
  expect(cards()).toHaveLength(11);
  const asked = page.network.mock.lastCall?.[0];
  expect(new URL(asked?.url ?? "").searchParams.get("page")).toBe("2");
  expect(screen.queryByRole("button", { name: "Load more orders" })).toBeNull();
});

it("keeps what it has when the next page does not come", async () => {
  page.reply(
    pageOf(
      Array.from({ length: 10 }, (_, index) => orderOf(20 - index)),
      1,
      11,
    ),
  );
  open();
  await screen.findByRole("link", { name: /0020/ });

  page.refuse(400, { code: "VALIDATION_FAILED" });
  await press("Load more orders");

  expect(await screen.findByText(/We couldn’t load more orders/)).toBeVisible();
  expect(cards()).toHaveLength(10);
  expect(screen.getByRole("button", { name: "Load more orders" })).toBeEnabled();
});

it("offers the shop while she has no orders", async () => {
  page.reply(pageOf([]));
  open();
  expect(await screen.findByRole("heading", { name: "No orders yet" })).toBeVisible();
  expect(screen.getByRole("link", { name: "See what’s new" })).toHaveAttribute("href", "/en/new");
});

it("says when the orders cannot be read, and tries again", async () => {
  page.refuse(400, { code: "VALIDATION_FAILED" });
  open();
  expect(await screen.findByText(/We couldn’t load your orders/)).toBeVisible();
  page.reply(pageOf([orderOf(1)]));
  await press("Try again");
  expect(await screen.findByRole("link", { name: /0001/ })).toBeVisible();
});

it("reads the list again when she comes back to the tab", async () => {
  page.reply(pageOf([orderOf(1)]));
  open();
  await screen.findByText("Pending");
  page.always(LIST, pageOf([orderOf(1, { status: "Confirmed" })]));
  window.dispatchEvent(new Event("visibilitychange"));
  expect(await screen.findByText("Confirmed")).toBeVisible();
});
