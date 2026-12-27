import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import messages from "../../../../../../../../packages/i18n/src/messages/ar.json";
import { showOrders as show } from "../../../orders/test-providers";
import { CouponReport } from "./CouponReport";

const { address, downloadCsv } = vi.hoisted(() => ({
  address: { query: "" },
  downloadCsv: vi.fn(),
}));
vi.mock("next/navigation", () => ({
  usePathname: () => "/ar/coupons/7/report",
  useSearchParams: () => new URLSearchParams(address.query),
}));
vi.mock("@/lib/download-csv", () => ({ downloadCsv }));
beforeEach(() => {
  address.query = "";
  downloadCsv.mockClear();
});

const t = messages.dashboard.coupons;
const coupon = {
  id: 7,
  name: "عيد الفطر",
  code: "EID20",
  codePrefix: null,
  codesCount: 1,
  type: "Percentage",
  value: 20,
  maxDiscount: 300,
  status: "Active",
};
const report = {
  uses: 4,
  customers: 3,
  discountTotal: 850,
  shippingDiscountTotal: 50,
  revenue: 3200,
  averageOrder: 1066.67,
  cancelledOrders: 2,
  returnedOrders: 1,
  usesPerDay: [
    { date: "2026-04-01", uses: 1 },
    { date: "2026-04-02", uses: 0 },
    { date: "2026-04-03", uses: 3 },
  ],
};
const use = {
  orderId: 31,
  orderNumber: "DK-1031",
  customerName: "منى أحمد",
  placedAt: "2026-04-03T10:00:00Z",
  code: "EID20",
  discount: 200,
  shippingDiscount: 0,
  orderStatus: "Cancelled",
};
const page = (items: object[], total = items.length) =>
  Response.json({ items, page: 1, pageSize: 24, total });

/** The API of the report; `more` answers instead for a path that ends so. */
function open(more: Record<string, (url: URL) => Response> = {}) {
  const asked: string[] = [];
  show(<CouponReport id={7} />, async (request) => {
    const url = new URL(request.url);
    asked.push(`${request.method} ${url.pathname.replace("/api/v1/admin/coupons/7", "")}`);
    for (const [end, answer] of Object.entries(more))
      if (url.pathname.endsWith(end)) return answer(url);
    if (url.pathname.endsWith("/coupons/7")) return Response.json(coupon);
    if (url.pathname.endsWith("/report")) return Response.json(report);
    if (url.pathname.endsWith("/uses")) return page([use]);
    throw new Error(`${request.method} ${request.url}`);
  });
  return asked;
}
const figure = async (name: string) => {
  const term = await screen.findByText(name, { selector: "dt" });
  return term.parentElement;
};

it("shows the figures, and what is not in them", async () => {
  open();
  expect(
    await screen.findByRole("heading", { level: 1, name: "تقرير عيد الفطر" }),
  ).toBeInTheDocument();
  expect(screen.getByText(/يحسب الطلبات بيوم الطلب، حتى التي لم تصل بعد/)).toBeVisible();
  await waitFor(async () => expect(await figure(t.report.uses)).toHaveTextContent("٤"));
  expect(await figure(t.report.uses)).toHaveTextContent("طلبات ملغية غير محسوبة: ٢");
  expect(await figure(t.report.uses)).toHaveTextContent("طلبات مرتجعة: ١");
  expect(await figure(t.report.customers)).toHaveTextContent("٣");
  expect(await figure(t.report.discountTotal)).toHaveTextContent(/٨٥٠.*منه شحن مجاني: ٥٠/);
  expect(await figure(t.report.revenue)).toHaveTextContent("٣٬٢٠٠");
  expect(await figure(t.report.averageOrder)).toHaveTextContent("١٬٠٦٦٫٦٧");
});

it("shows the uses of each day, also as a table", async () => {
  open();
  const table = within(await screen.findByRole("table", { name: t.report.perDay }));
  expect(table.getAllByRole("row").map((row) => row.textContent)).toEqual([
    `${t.report.day}${t.report.uses}`,
    "١ أبريل١",
    "٢ أبريل٠",
    "٣ أبريل٣",
  ]);
  expect(screen.getByText("من ١ أبريل إلى ٣ أبريل")).toBeInTheDocument();
});

it("says so when nothing happened yet", async () => {
  open({
    "/report": () =>
      Response.json({
        ...report,
        uses: 0,
        averageOrder: null,
        cancelledOrders: 0,
        returnedOrders: 0,
        usesPerDay: [{ date: "2026-04-01", uses: 0 }],
      }),
    "/uses": () => page([]),
  });
  expect(await screen.findByText(t.report.noUses)).toBeInTheDocument();
  expect(await screen.findByText(t.report.ordersEmpty)).toBeInTheDocument();
  expect(await figure(t.report.averageOrder)).toHaveTextContent("—");
  expect(await figure(t.report.uses)).not.toHaveTextContent("ملغية");
});

it("lists the orders with their status, and a customer who deleted her account", async () => {
  open({
    "/uses": () =>
      page([
        use,
        {
          ...use,
          orderId: 30,
          orderNumber: "DK-1030",
          customerName: null,
          discount: 0,
          shippingDiscount: 60,
          orderStatus: "Delivered",
        },
      ]),
  });
  const first = (await screen.findByRole("link", { name: "DK-1031" })).closest("tr");
  expect(screen.getByRole("link", { name: "DK-1031" })).toHaveAttribute("href", "/ar/orders/31");
  expect(first).toHaveTextContent(/منى أحمد.*EID20.*٢٠٠.*ملغي/);
  const second = screen.getByRole("link", { name: "DK-1030" }).closest("tr");
  expect(second).toHaveTextContent(/عميلة محذوفة.*٦٠.*شحن مجاني.*تم التوصيل/);
  // A coupon with one code has no list of codes.
  expect(screen.queryByRole("heading", { name: t.report.codes })).not.toBeInTheDocument();
});

it("saves the uses as a file, and says when they are too many", async () => {
  const asked = open({ "/uses/export": () => new Response("a,b") });
  fireEvent.click(await screen.findByRole("button", { name: /^تصدير CSV/ }));
  await waitFor(() =>
    expect(downloadCsv).toHaveBeenCalledExactlyOnceWith("a,b", "coupon-EID20-uses"),
  );
  expect(asked).toContain("POST /uses/export");
});

it("says when a file has no room for the uses", async () => {
  open({
    "/uses/export": () =>
      Response.json(
        { title: "x", status: 409, code: "EXPORT_TOO_LARGE", errors: {}, traceId: "x" },
        { status: 409 },
      ),
  });
  fireEvent.click(await screen.findByRole("button", { name: /^تصدير CSV/ }));
  expect(await screen.findByText(t.report.tooLarge)).toBeInTheDocument();
  expect(downloadCsv).not.toHaveBeenCalled();
});

it("lists the codes of a batch on their own pages, with their file", async () => {
  address.query = "page=2&codes=2";
  const pages: (string | null)[] = [];
  open({
    "/coupons/7": () => Response.json({ ...coupon, code: null, codePrefix: "RMD", codesCount: 50 }),
    "/codes": (url) => {
      pages.push(url.searchParams.get("page"));
      return page(
        [
          { code: "RMD-4H7K2P", orderId: 31, orderNumber: "DK-1031" },
          { code: "RMD-9Q3WXA", orderId: null, orderNumber: null },
        ],
        50,
      );
    },
    "/uses": () => page([use], 60),
    "/codes/export": () => new Response("codes"),
  });
  const codes = within(await screen.findByRole("region", { name: t.report.codes }));
  const used = (await codes.findByText("RMD-4H7K2P")).closest("tr");
  expect(codes.getByText("RMD-4H7K2P")).toHaveAttribute("dir", "ltr");
  expect(used).toHaveTextContent("DK-1031");
  expect(codes.getByText("RMD-9Q3WXA").closest("tr")).toHaveTextContent(t.report.notUsed);
  expect(pages).toEqual(["2"]);
  // Two tables on one page: each names its own pages.
  await waitFor(() =>
    expect(
      screen
        .getAllByRole("navigation", { name: /^صفحات جدول/ })
        .map((pager) => pager.getAttribute("aria-label")),
    ).toEqual([`صفحات جدول: ${t.report.orders}`, `صفحات جدول: ${t.report.codes}`]),
  );
  // The other table keeps its page.
  expect(codes.getAllByRole("link").map((link) => link.getAttribute("href"))).toContain(
    "/ar/coupons/7/report?page=2&codes=3",
  );
  fireEvent.click(codes.getByRole("button", { name: /^تصدير CSV/ }));
  await waitFor(() =>
    expect(downloadCsv).toHaveBeenCalledExactlyOnceWith("codes", "coupon-RMD-codes"),
  );
});

it("says when there is no such coupon", async () => {
  open({
    "/coupons/7": () =>
      Response.json(
        { title: "x", status: 404, code: "COUPON_NOT_FOUND", errors: {}, traceId: "x" },
        { status: 404 },
      ),
  });
  expect(await screen.findByRole("heading", { name: t.form.notFound })).toBeInTheDocument();
});
