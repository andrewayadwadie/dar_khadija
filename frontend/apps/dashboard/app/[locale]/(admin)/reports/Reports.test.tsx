import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { PageGuard } from "@/components/PageGuard";
import { showOrders } from "../orders/test-providers";
import { Reports } from "./Reports";
import Sales from "./sales/page";
import Categories from "./categories/page";
import Products from "./products/page";
import Governorates from "./governorates/page";
import Coupons from "./coupons/page";
import Cancellations from "./cancellations/page";

const { downloadCsv, address } = vi.hoisted(() => ({
  downloadCsv: vi.fn(),
  address: { path: "", query: "" },
}));
vi.mock("next/image", () => ({ default: () => null }));
vi.mock("next/navigation", () => ({
  usePathname: () => address.path,
  useSearchParams: () => new URLSearchParams(address.query),
  useRouter: () => ({ push: vi.fn() }),
}));
vi.mock("@/lib/download-csv", () => ({ downloadCsv }));
const tabs = {
  sales: Sales,
  categories: Categories,
  products: Products,
  governorates: Governorates,
  coupons: Coupons,
  cancellations: Cancellations,
};
const custom = "period=Custom&from=2025-01-01&to=2025-01-31";
const range = { from: "2025-01-01", to: "2025-01-31" };
const sale = {
  ...range,
  placed: 4,
  delivered: 3,
  revenue: 612.5,
  discount: 30,
  deliveryFees: 60,
  collected: 672.5,
};
const item = {
  id: 2,
  nameAr: "عبايات",
  nameEn: "Abayas",
  pieces: 3,
  revenue: 612.5,
  isDeleted: true,
};
const totals = { pieces: 11, revenue: 975 };
beforeEach(() => {
  address.query = custom;
  downloadCsv.mockClear();
});
function open(
  tab: keyof typeof tabs,
  data: object | Promise<object>,
  allowed = true,
  tooLarge = false,
) {
  address.path = "/ar/reports/" + tab;
  const View = tabs[tab];
  const requests: URL[] = [];
  const bodies: unknown[] = [];
  showOrders(
    <PageGuard>
      <Reports>
        <View />
      </Reports>
    </PageGuard>,
    async (request) => {
      const url = new URL(request.url);
      if (url.pathname.endsWith("/auth/me"))
        return Response.json({ permissions: allowed ? ["reports.read"] : [] });
      requests.push(url);
      if (url.pathname.endsWith("/export")) {
        bodies.push(await request.json());
        return tooLarge
          ? Response.json({ code: "EXPORT_TOO_LARGE", status: 400 }, { status: 400 })
          : new Response("ملف");
      }
      if (!url.pathname.endsWith("/reports/" + tab)) throw Error(url.pathname);
      const given = await data;
      return given instanceof Response ? given : Response.json({ range, ...given });
    },
  );
  return { requests, bodies };
}
const table = async (name: string) => within(await screen.findByRole("table", { name }));
const last = async (name: string) => {
  const grid = await table(name);
  await grid.findByText("الإجمالي");
  return grid.getAllByRole("row").at(-1);
};
it("keeps both days on every tab, groups sales, and exports exactly the displayed period and grouping", async () => {
  const { requests, bodies } = open("sales", { rows: [sale], total: sale });
  const nav = within(await screen.findByRole("navigation", { name: "التقارير" }));
  expect(nav.getAllByRole("link").map((a) => a.getAttribute("href"))).toEqual(
    Object.keys(tabs).map((tab) => "/ar/reports/" + tab + "?" + custom),
  );
  expect(await last("المبيعات")).toHaveTextContent(/الإجمالي.*٤.*٣.*٦١٢٫٥.*٣٠.*٦٠.*٦٧٢٫٥/);
  expect(screen.getByText(/المبيعات بيوم التوصيل/)).toBeVisible();
  expect(screen.getAllByRole("table")).toHaveLength(2);
  expect(requests[0]?.searchParams.get("groupBy")).toBe("Day");
  fireEvent.click(screen.getByRole("button", { name: "الأسبوع" }));
  expect(screen.getByText("يبدأ الأسبوع يوم السبت.")).toBeVisible();
  await waitFor(() => expect(requests.at(-1)?.searchParams.get("groupBy")).toBe("Week"));
  fireEvent.click(screen.getByRole("button", { name: "تصدير CSV" }));
  await waitFor(() => expect(downloadCsv).toHaveBeenCalledWith("ملف", "sales"));
  expect(bodies).toEqual([{ report: "Sales", period: "Custom", ...range, groupBy: "Week" }]);
  fireEvent.click(screen.getByRole("button", { name: "الشهر" }));
  await waitFor(() => expect(requests.at(-1)?.searchParams.get("groupBy")).toBe("Month"));
});
it("includes child categories under their parent and uses the server total", async () => {
  open("categories", {
    rows: [{ ...item, children: [{ ...item, id: 3, nameAr: "فرعي" }] }],
    total: totals,
  });
  expect(await last("الأقسام")).toHaveTextContent(/١١.*٩٧٥/);
  expect(screen.getByText("فرعي")).toBeVisible();
  expect(screen.getByText(/القسم الرئيسي يشمل/)).toBeVisible();
});
it("shows the total across all products and keeps the days on page links", async () => {
  const { requests } = open("products", {
    items: [item],
    page: 1,
    pageSize: 50,
    total: 60,
    totals,
  });
  expect(await last("المنتجات")).toHaveTextContent(/١١.*٩٧٥/);
  expect(screen.getByText("محذوف")).toBeVisible();
  expect(requests[0]?.searchParams.get("page")).toBe("1");
  expect(
    screen
      .getAllByRole("link")
      .some((l) => l.getAttribute("href") === "/ar/reports/products?" + custom + "&page=2"),
  ).toBe(true);
  expect(screen.getByText(/المنتج المحذوف/)).toBeVisible();
});
it("shows the fees beside the revenue", async () => {
  const row = { ...item, orders: 4, deliveryFees: 65 };
  open("governorates", { rows: [row], total: row });
  expect(await last("المحافظات")).toHaveTextContent(/٤.*٦١٢٫٥.*٦٥/);
  expect(screen.getByText(/حسب محافظة التوصيل/)).toBeVisible();
});
it("links the coupon report, explains its different basis, and keeps orders without one", async () => {
  const row = { id: 9, code: "SALE", orders: 3, discount: 5, waivedDelivery: 15, revenue: 89 };
  open("coupons", { rows: [row, { ...row, id: null, code: null }], total: row });
  expect(await last("الكوبونات")).toHaveTextContent(/٣.*٥.*١٥.*٨٩/);
  expect(screen.getByRole("link", { name: "SALE" })).toHaveAttribute(
    "href",
    "/ar/coupons/9/report",
  );
  expect(screen.getByText("بدون كوبون")).toBeVisible();
  expect(screen.getByText(/تقرير كل كوبون/)).toBeVisible();
});
const cancellations = {
  placed: 4,
  open: 3,
  delivered: 0,
  cancelled: 1,
  cancelledRate: 0.25,
  returned: 0,
  returnedRate: null,
  returnedLinesValue: 0,
  byReason: [{ reason: "NoAnswer", by: "Staff", count: 1 }],
};
it("keeps the place of the figures, and shows the note about open orders with the table", async () => {
  let answer: (data: object) => void = () => {};
  open("cancellations", new Promise<object>((resolve) => (answer = resolve)));
  expect(await screen.findByText(/^نسبة الإلغاء/)).toBeVisible();
  expect(screen.queryByRole("table")).not.toBeInTheDocument();
  answer(cancellations);
  expect(await screen.findByRole("table", { name: "الإلغاء والإرجاع" })).toBeVisible();
  expect(screen.getByText(/فقد تتغير النسب/)).toBeVisible();
});
it("explains open orders, absent rates and cancellation reasons", async () => {
  open("cancellations", cancellations);
  expect(await screen.findByText(/فقد تتغير النسب/)).toHaveTextContent("٣");
  expect(screen.getByText(/٢٥٪/)).toBeVisible();
  expect(screen.getByText("—")).toBeVisible();
  expect(screen.getByText("عدم الرد").closest("tr")).toHaveTextContent(/المتجر.*١/);
  expect(await last("الإلغاء والإرجاع")).toHaveTextContent("١");
});
it("shows an empty result and explains a refused export", async () => {
  open("categories", { rows: [], total: { pieces: 0, revenue: 0 } }, true, true);
  expect(await screen.findByText(/لا توجد طلبات تم توصيلها/)).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "تصدير CSV" }));
  expect(await screen.findByText(/اختاري فترة أقصر/)).toBeVisible();
  expect(downloadCsv).not.toHaveBeenCalled();
});
it("shows loading rows and offers another try", async () => {
  open("sales", Response.json({ code: "FORBIDDEN", status: 403 }, { status: 403 }));
  expect(await screen.findByRole("table", { busy: true })).toBeInTheDocument();
  expect(await screen.findByRole("button", { name: "إعادة المحاولة" })).toBeVisible();
});
it("does not ask for a report for order staff", async () => {
  const { requests } = open("sales", {}, false);
  expect(await screen.findByText(/صفحة التقارير متاحة/)).toBeVisible();
  expect(requests).toEqual([]);
});

it("shows a quiet sales chart with zero totals for a period without deliveries", async () => {
  const empty = { ...sale, delivered: 0, revenue: 0, discount: 0, deliveryFees: 0, collected: 0 };
  open("sales", { rows: [empty], total: empty });
  expect(await last("المبيعات")).toHaveTextContent(/الإجمالي.*٤.*٠/);
  expect(screen.getByText(/لا توجد طلبات تم توصيلها/)).toBeVisible();
  expect(screen.getAllByRole("table")).toHaveLength(1);
});

it("exports every product, without sending a page or a sales grouping", async () => {
  address.query = "period=Last30&page=2";
  const { requests, bodies } = open("products", {
    items: [item],
    page: 2,
    pageSize: 50,
    total: 51,
    totals,
  });
  await last("المنتجات");
  expect(requests[0]?.searchParams.get("page")).toBe("2");
  expect(screen.getByText("عرض ٥١–٥١ من ٥١")).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "تصدير CSV" }));
  await waitFor(() => expect(bodies).toEqual([{ report: "Products", period: "Last30" }]));
});
