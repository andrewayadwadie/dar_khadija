import { focusManager } from "@tanstack/react-query";
import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  answers,
  MANAGER,
  nothing,
  ORDER_STAFF,
  orders,
  type Path,
  refused,
  sales,
  showOverview,
  words,
} from "./testing";

const t = words.overview;
let address = "";
vi.mock("next/navigation", () => ({
  usePathname: () => "/ar",
  useRouter: () => ({ push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(address),
}));

beforeEach(() => {
  address = "";
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-26T08:42:30Z") });
});
afterEach(() => {
  focusManager.setFocused(undefined);
  vi.useRealTimers();
});

const never = () => new Promise(() => {});
/** A tile's texts one after the other, without the invisible marks around a number. */
const plain = (text: string | null | undefined) =>
  (text ?? "").replace(/[‎‏؜⁦-⁩]/g, "").replace(/ /g, " ");
const tile = (label: string) =>
  [...(screen.getByText(label, { selector: "dt" }).parentElement?.children ?? [])].map((part) =>
    plain(part.textContent),
  );
/** The card, or the section, under this title. */
const part = (title: string | RegExp) => {
  const heading = screen.getByRole("heading", { level: 2, name: title });
  return within(heading.closest("section") as HTMLElement);
};
const n = (text: string, number: string) => text.replace("{n}", number);

describe("for the Owner and Managers", () => {
  it("greets her by her first name, with the day", async () => {
    showOverview(MANAGER);
    expect(await screen.findByRole("heading", { level: 1 })).toHaveTextContent("صباح الخير، ندى");
    expect(screen.getByText("السبت، ٢٦ ديسمبر ٢٠٢٦")).toBeInTheDocument();
  });

  it("greets her differently from noon on, by Cairo's clock", async () => {
    vi.setSystemTime(new Date("2026-12-26T10:00:00Z"));
    showOverview(MANAGER);
    expect(await screen.findByRole("heading", { level: 1 })).toHaveTextContent("مساء الخير، ندى");
  });

  it("shows the five figures, how they changed, and what they leave out", async () => {
    showOverview(MANAGER);
    await screen.findByText(t.delivered, { selector: "dt" });
    await waitFor(() => expect(tile(t.delivered)[1]).toContain("١٨"));

    expect(screen.getAllByRole("term").map((term) => term.textContent)).toEqual([
      t.delivered,
      t.expected,
      t.placed,
      words.coupons.report.averageOrder,
      t.newCustomers,
    ]);
    expect(tile(t.delivered)).toEqual([
      t.delivered,
      "١٨٬٤٥٠ ج.م",
      "+١٢٪ عن أمس في نفس الوقتزيادة ١٢٪ عن أمس في نفس الوقت",
      words.coupons.report.revenueNote,
    ]);
    expect(tile(t.expected)).toEqual([t.expected, "٩٬٢٠٠ ج.م", t.expectedNote]);
    expect(tile(t.placed)).toEqual([
      t.placed,
      "٢٤",
      "+٦ عن أمس في نفس الوقتزيادة ٦ عن أمس في نفس الوقت",
    ]);
    expect(tile(words.coupons.report.averageOrder)).toEqual([
      words.coupons.report.averageOrder,
      "١٬٢٣٠ ج.م",
      "-٣٪ عن أمس في نفس الوقتانخفاض ٣٪ عن أمس في نفس الوقت",
      t.averageNote,
    ]);
    expect(tile(t.newCustomers)).toEqual([t.newCustomers, "٩", "بدون تغيير عن أمس في نفس الوقت"]);
  });

  it("compares with nothing when there was nothing, and shows no average without orders", async () => {
    showOverview(MANAGER, {
      "/overview/sales": {
        ...sales,
        delivered: { value: 0, previous: 0 },
        averageOrder: { value: null, previous: 900 },
      },
    });
    await waitFor(() => expect(tile(t.delivered)[2]).toBe(t.nothingBefore));
    expect(tile(words.coupons.report.averageOrder)).toEqual([
      words.coupons.report.averageOrder,
      "—",
      t.averageNote,
    ]);
  });

  it("asks for the days in the address, and says that today is not over", async () => {
    address = "period=Custom&from=2026-12-01&to=2026-12-26";
    const { askedFor } = showOverview(MANAGER);
    expect(await screen.findByText(t.comparedUntilNow)).toBeInTheDocument();
    for (const path of ["/overview/sales", "/overview/orders", "/overview/top"] as const)
      expect(askedFor(path).map(({ query }) => query)).toEqual([
        { period: "Custom", from: "2026-12-01", to: "2026-12-26" },
      ]);
  });

  it.each([
    ["period=Last30", 1],
    ["period=Custom&from=2026-12-01&to=2026-12-26", 1],
    ["period=Custom&from=2026-12-01&to=2026-12-25", 0],
  ])("knows from the days alone whether today is part of them: %s", async (days, lines) => {
    address = days;
    showOverview(MANAGER, { "/overview/sales": never, "/overview/orders": never });
    await screen.findByText(t.delivered, { selector: "dt" });
    expect(screen.queryAllByText(t.comparedUntilNow)).toHaveLength(lines);
  });

  it("says nothing about today when the words of the tiles already do, or it is no part of it", async () => {
    showOverview(MANAGER);
    await screen.findByText(n(t.updated.replace("{time}", "{n}"), "١٠:٤٢ ص"));
    expect(screen.queryByText(t.comparedUntilNow)).not.toBeInTheDocument();
  });

  it("draws the sales of the last 14 days for a shorter period, in two numbers", async () => {
    showOverview(MANAGER);
    const table = await screen.findByRole("table", { name: t.chart.perDay });
    expect(
      within(table)
        .getAllByRole("columnheader")
        .map((cell) => cell.textContent),
    ).toEqual([t.chart.day, t.chart.delivered, t.chart.expected]);
    const rows = within(table).getAllByRole("row");
    expect(rows).toHaveLength(15);
    expect(plain(rows[14]?.textContent)).toBe("٢٦ ديسمبر١٨٬٤٥٠ ج.م٩٬٢٠٠ ج.م");
    expect(screen.getByText("١٤ يوماً حتى ٢٦ ديسمبر")).toBeInTheDocument();
  });

  it("draws a long period month by month", async () => {
    address = "period=Custom&from=2026-09-15&to=2026-12-26";
    showOverview(MANAGER, {
      "/overview/sales": {
        ...sales,
        range: { from: "2026-09-15", to: "2026-12-26" },
        chart: {
          unit: "Month",
          points: [
            { from: "2026-09-15", to: "2026-09-30", delivered: 100, expected: 0 },
            { from: "2026-10-01", to: "2026-10-31", delivered: 200, expected: 0 },
          ],
        },
      },
    });
    const table = await screen.findByRole("table", { name: t.chart.perMonth });
    expect(
      within(table)
        .getAllByRole("rowheader")
        .map((cell) => cell.textContent),
    ).toEqual(["سبتمبر", "أكتوبر"]);
    expect(screen.getByText("من ١٥ سبتمبر إلى ٢٦ ديسمبر")).toBeInTheDocument();
  });

  it("opens the orders of a status from the strip, whatever the period", async () => {
    address = "period=Last30";
    showOverview(MANAGER);
    const strip = await waitFor(() => {
      const found = part(t.byStatus);
      expect(found.getByRole("link", { name: /بانتظار التأكيد: ٧/ })).toBeInTheDocument();
      return found;
    });
    const links = strip.getAllByRole("link").map((link) => link.getAttribute("href"));
    expect(links).toEqual([
      "/ar/orders",
      "/ar/orders?status=Pending",
      "/ar/orders?status=Confirmed",
      "/ar/orders?status=Preparing",
      "/ar/orders?status=Shipped",
      "/ar/orders?status=Delivered",
      "/ar/orders?status=Cancelled",
      "/ar/orders?status=Returned",
    ]);
    // A status that no order has is not in the answer.
    expect(strip.getByRole("link", { name: /ملغي: ٠/ })).toBeInTheDocument();
  });

  it("shows what sold best, and says when a product is gone", async () => {
    address = "period=Last30";
    showOverview(MANAGER);
    const products = await screen.findByRole("table", { name: t.products.title });
    await within(products).findByText("عباية الندى");
    const cells = (row?: HTMLElement) =>
      row && Array.from(row.children, ({ textContent }) => plain(textContent));
    const [, first, second] = within(products).getAllByRole("row");
    // The number is there twice: a phone shows it under the name, and not the column.
    expect(cells(first)).toEqual(["عباية الندىالقطع: ١٢", "١٢", "٩٬٦٠٠ ج.م"]);
    expect(second).toHaveTextContent(words.reviews.deletedProduct);

    const coupons = screen.getByRole("table", { name: t.coupons.title });
    const rows = within(coupons).getAllByRole("row");
    expect(cells(rows[1])).toEqual(["EID25الطلبات: ٦", "٦", "٩٠٠ ج.م", "٥٬١٠٠ ج.م"]);
    expect(rows[2]).toHaveTextContent("VIP وأكواد أخرى");
    expect(screen.getByRole("link", { name: "تقرير المنتجات" })).toHaveAttribute(
      "href",
      "/ar/reports/products?period=Last30",
    );
    expect(screen.getByRole("link", { name: "تقرير الكوبونات" })).toHaveAttribute(
      "href",
      "/ar/reports/coupons?period=Last30",
    );
  });

  it("marks the searches that found nothing, of the same days", async () => {
    const { askedFor } = showOverview(MANAGER);
    await screen.findByText("بيجامة");
    const searches = part(words.insights.report.top).getAllByRole("listitem");
    expect(searches.map((row) => row.textContent)).toEqual([
      "عباية سوداء٣١ عملية بحث",
      "بيجامةبدون نتائجعمليتا بحث",
    ]);
    expect(askedFor("/insights/search").map(({ query }) => query)).toEqual([sales.range]);
  });

  it("shows what waits, with how many in all and the way to the rest", async () => {
    const { askedFor } = showOverview(MANAGER);
    const late = await waitFor(() => part(n(t.late, "٥")));
    expect(late.getAllByRole("listitem")).toHaveLength(3);
    expect(late.getByRole("link", { name: "DK-26-31" })).toHaveAttribute("href", "/ar/orders/31");
    expect(late.getByRole("link", { name: t.allLate })).toHaveAttribute(
      "href",
      "/ar/orders?late=1",
    );
    expect(askedFor("/orders/search").map(({ body }) => body)).toEqual([
      { late: true, page: 1, pageSize: 3 },
    ]);

    const reviews = await waitFor(() => part(n(t.reviews, "٤")));
    expect(reviews.getAllByRole("listitem")).toHaveLength(2);
    expect(reviews.getByRole("link", { name: t.reviewThem })).toHaveAttribute(
      "href",
      "/ar/reviews",
    );
    expect(askedFor("/reviews").map(({ query }) => query)).toEqual([
      { status: "Pending", withComment: "true", page: "1", pageSize: "2" },
    ]);

    const messages = await waitFor(() => part(n(t.messages, "٦")));
    expect(messages.getAllByRole("listitem")).toHaveLength(2);
    expect(messages.getByRole("link", { name: /سارة 1/ })).toHaveAttribute(
      "href",
      "/ar/messages/1",
    );
    expect(askedFor("/messages/search").map(({ body }) => body)).toEqual([
      { status: "New", page: 1, pageSize: 2 },
    ]);
  });

  it("says when nothing waits, and leaves out the late orders", async () => {
    showOverview(MANAGER, {
      "/orders/search": nothing,
      "/reviews": nothing,
      "/messages/search": nothing,
    });
    expect(await screen.findByText(words.reviews.emptyPending)).toBeInTheDocument();
    expect(await screen.findByText(words.messages.emptyNew)).toBeInTheDocument();
    expect(screen.queryByText(t.allLate)).not.toBeInTheDocument();
  });

  it("says when nothing was sold, looked for or used", async () => {
    showOverview(MANAGER, {
      "/overview/sales": {
        ...sales,
        chart: { unit: "Day", points: [{ ...sales.range, delivered: 0, expected: 0 }] },
      },
      "/overview/top": { range: sales.range, products: [], coupons: [] },
      "/insights/search": { total: 0, top: [], zeroResults: [] },
    });
    for (const text of [
      t.chart.empty,
      t.products.empty,
      t.coupons.empty,
      words.insights.report.topEmpty,
    ])
      expect(await screen.findByText(text)).toBeInTheDocument();
  });

  it("warns when emails do not arrive or have no address", async () => {
    showOverview(MANAGER, {
      "/settings": { contact: { brandEmail: null, version: 1 }, phones: [], socialLinks: [] },
      "/messages/counts": { ...(answers["/messages/counts"] as object), emailsFail: true },
    });
    expect(await screen.findByText(t.brandEmailMissing)).toBeInTheDocument();
    expect(screen.getByText(words.messages.emailsFail)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: t.openMessages })).toHaveAttribute(
      "href",
      "/ar/messages",
    );
  });

  it("holds the page until the warnings are known, and opens it when they cannot be", async () => {
    showOverview(MANAGER, { "/settings": never });
    await screen.findByRole("status", { name: words.common.loading });
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(screen.queryByRole("heading", { level: 1 })).not.toBeInTheDocument();
  });

  it("opens without warnings that cannot be read", async () => {
    showOverview(MANAGER, { "/settings": refused, "/messages/counts": refused });
    expect(await screen.findByRole("heading", { level: 1 })).toBeInTheDocument();
    expect(screen.queryByText(t.brandEmailMissing)).not.toBeInTheDocument();
  });

  const cards: [string, Path, () => HTMLElement][] = [
    ["the low stock", "/stock/low", () => section("المخزون القليل (—)")],
    ["the status strip", "/orders/counts", () => section(t.byStatus)],
    ["the late orders", "/orders/search", () => section(n(t.late, "—"))],
    ["the reviews", "/reviews", () => section(n(t.reviews, "—"))],
    ["the messages", "/messages/search", () => section(n(t.messages, "—"))],
    ["the searches", "/insights/search", () => section(words.insights.report.top)],
    ["the products", "/overview/top", () => section(t.products.title)],
    ["the coupons", "/overview/top", () => section(t.coupons.title)],
    ["the chart", "/overview/sales", () => section(t.chart.perDay)],
    ["the figures", "/overview/sales", () => screen.getByRole("region", { name: t.figures })],
  ];
  const section = (title: string) =>
    screen.getByRole("heading", { level: 2, name: title }).closest("section") as HTMLElement;

  it.each(cards)("lets %s fail alone, and try again", async (_name, path, card) => {
    let isBroken = true;
    showOverview(MANAGER, { [path]: () => (isBroken ? refused() : answers[path]) });
    const alert = await waitFor(() => within(card()).getByRole("alert"));
    // The orders placed come from another question, and the rest of the page does not notice.
    expect(tile(t.placed)[1]).toBe("٢٤");

    isBroken = false;
    await userEvent.click(within(alert).getByRole("button", { name: words.common.retry }));
    await waitFor(() => expect(alert).not.toBeInTheDocument());
  });

  it("asks again together when she comes back after two minutes, and not before", async () => {
    const { askedFor } = showOverview(MANAGER);
    await screen.findByText("عباية الندى");
    const paths = ["/overview/sales", "/overview/orders", "/overview/top"] as const;
    const times = () => paths.map((path) => askedFor(path).length);
    const comeBack = () =>
      act(() => {
        focusManager.setFocused(false);
        focusManager.setFocused(true);
      });

    vi.setSystemTime(new Date("2026-12-26T08:44:00Z"));
    comeBack();
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(times()).toEqual([1, 1, 1]);

    vi.setSystemTime(new Date("2026-12-26T08:45:00Z"));
    comeBack();
    await waitFor(() => expect(times()).toEqual([2, 2, 2]));
  });
});

describe("for order staff", () => {
  it("shows the orders alone, and asks for nothing else", async () => {
    const { paths } = showOverview(ORDER_STAFF);
    await waitFor(() => expect(tile(t.placed)[1]).toBe("٢٤"));
    await waitFor(() => part(n(t.late, "٥")));
    expect(screen.getAllByRole("term")).toHaveLength(1);
    expect(screen.getAllByRole("heading").map((heading) => heading.textContent)).toEqual([
      "صباح الخير، ندى",
      t.byStatus,
      n(t.late, "٥"),
    ]);
    expect(paths()).toEqual(["/orders/counts", "/orders/search", "/overview/orders"]);
  });

  it("takes the time from the orders", async () => {
    showOverview(ORDER_STAFF, {
      "/overview/orders": { ...orders, takenAt: "2026-12-26T08:40:00Z" },
    });
    expect(await screen.findByText(/١٠:٤٠/)).toBeInTheDocument();
  });

  it("says when the orders cannot be read", async () => {
    showOverview(ORDER_STAFF, { "/overview/orders": refused });
    const figures = await screen.findByRole("region", { name: t.figures });
    expect(await within(figures).findByRole("alert")).toBeInTheDocument();
    expect(screen.queryByRole("term")).not.toBeInTheDocument();
  });
});

it("shows the first four variants, sold out first, their total and where to adjust stock", async () => {
  const { askedFor } = showOverview(MANAGER);
  const stock = await waitFor(() => part("المخزون القليل (٧)"));
  expect(askedFor("/stock/low")[0]?.query).toEqual({ page: "1", pageSize: "4" });
  const items = stock.getAllByRole("listitem");
  expect(items).toHaveLength(4);
  expect(items[0]).toHaveTextContent(/فستان.*وردي.*M.*نفد/);
  expect(items[1]).toHaveTextContent(/باقي ١/);
  expect(stock.getByRole("link", { name: "كل المخزون القليل" })).toHaveAttribute(
    "href",
    "/ar/catalog/stock/low",
  );
});
it("says when no variant is running low", async () => {
  showOverview(MANAGER, { "/stock/low": nothing });
  expect(await screen.findByText(words.catalog.lowStock.empty)).toBeVisible();
});
