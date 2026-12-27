import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { SearchTextProvider } from "@/lib/search-text";
import { showOrders } from "../orders/test-providers";
import { SearchResults } from "./SearchResults";

const push = vi.fn();
let params = "";
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push }),
  usePathname: () => "/ar/search",
  useSearchParams: () => new URLSearchParams(params),
}));
beforeEach(() => {
  params = "";
  push.mockClear();
});
const inspectKeys = vi.fn<() => string>();
function Keys() {
  const client = useQueryClient();
  useEffect(() => {
    inspectKeys.mockImplementation(() =>
      JSON.stringify(
        client
          .getQueryCache()
          .getAll()
          .map((q) => q.queryKey),
      ),
    );
  }, [client]);
  return null;
}
function open(fail = false, products?: Promise<void>) {
  const requests: Request[] = [];
  showOrders(
    <SearchTextProvider>
      <Keys />
      <SearchResults />
    </SearchTextProvider>,
    async (request) => {
      requests.push(request.clone());
      const { q, page, pageSize } = await request.json();
      const group = new URL(request.url).pathname.split("/").at(-2);
      const rows = Array.from({ length: q === "none" ? 0 : 6 }, (_, id) => ({
        id: id + 1,
        number: "DK-26-" + id,
        customerName: "سارة",
        status: group === "products" ? "Active" : "Pending",
        name: "ندى " + id,
        phone: "+201011223344",
        nameAr: "عباية " + id,
        price: 90,
        placedAt: "2026-01-01T00:00:00Z",
        total: 100,
      }));
      if (group === "customers") return Response.json(rows);
      if (group === "products") await products;
      if (group === "products" && fail)
        return Response.json({ code: "FAIL", status: 400 }, { status: 400 });
      return Response.json({
        items: rows.slice(0, pageSize),
        total: rows.length ? 53 : 0,
        page,
        pageSize,
      });
    },
  );
  return requests;
}
function search(text: string) {
  const input = screen.getByRole("searchbox");
  fireEvent.change(input, { target: { value: text } });
  fireEvent.submit(screen.getByRole("search"));
}
it("asks for text after a reload or a blank search, then shows five per group with private POST bodies", async () => {
  const requests = open();
  search("   ");
  expect(screen.getByText(/اكتبي في مربع البحث/)).toBeVisible();
  expect(requests).toHaveLength(0);
  const phone = "01012345678";
  search(phone);
  expect(await screen.findByRole("link", { name: "DK-26-0" })).toHaveAttribute(
    "href",
    "/ar/orders/1",
  );
  expect(await screen.findByRole("link", { name: "ندى 0" })).toHaveAttribute(
    "href",
    "/ar/customers/1",
  );
  expect(await screen.findByRole("link", { name: "عباية 0" })).toHaveAttribute(
    "href",
    "/ar/catalog/products/1/edit",
  );
  for (const table of screen.getAllByRole("table"))
    expect(within(table).getAllByRole("row")).toHaveLength(6);
  expect(screen.getByText(/تظهر أول ٥/)).toBeVisible();
  expect(screen.getByRole("link", { name: "كل الطلبات المطابقة" })).toHaveAttribute(
    "href",
    "/ar/search?group=orders",
  );
  expect(screen.getByRole("link", { name: "كل المنتجات المطابقة" })).toHaveAttribute(
    "href",
    "/ar/search?group=products",
  );
  expect(requests).toHaveLength(3);
  for (const request of requests) {
    expect(request.method).toBe("POST");
    expect(request.url).not.toContain(phone);
    expect((await request.json()).q).toBe(phone);
  }
  expect(inspectKeys()).not.toContain(phone);
  expect(JSON.stringify([localStorage, sessionStorage, push.mock.calls])).not.toContain(phone);
  search("none");
  expect(await screen.findByText(/لا توجد نتائج/)).toBeVisible();
  expect(screen.queryAllByRole("table")).toHaveLength(0);
  expect(requests).toHaveLength(6);
});
it("shows the groups together, and brings her to where the results begin", async () => {
  let answer = () => {};
  const requests = open(false, new Promise((resolve) => (answer = resolve)));
  search("ندى");
  const summary = screen.getByText(/نتائج/, { selector: "p" });
  expect(summary).toHaveFocus();
  await waitFor(() => expect(requests).toHaveLength(3));
  expect(await screen.findByRole("status", { name: "جارٍ التحميل" })).toBeInTheDocument();
  expect(screen.queryAllByRole("table")).toHaveLength(0);
  answer();
  await waitFor(() => expect(screen.getAllByRole("table")).toHaveLength(3));
  expect(summary).toHaveFocus();
});
it("keeps the other two groups when products fail", async () => {
  open(true);
  search("ندى");
  expect(await screen.findByText("تعذّر تحميل البيانات")).toBeVisible();
  expect(screen.getByText("DK-26-0")).toBeVisible();
  expect(screen.getByText("ندى 0")).toBeVisible();
});
it.each(["products", "orders"])("shows only the requested page of %s", async (group) => {
  params = "group=" + group + "&page=2";
  const requests = open();
  search("معطف");
  await waitFor(() => expect(requests).toHaveLength(1));
  expect(requests[0]?.url).toContain("/" + group + "/search");
  expect(await requests[0]?.json()).toMatchObject({ page: 2, pageSize: 24 });
  expect(await screen.findByRole("link", { name: "العودة إلى كل النتائج" })).toHaveAttribute(
    "href",
    "/ar/search",
  );
  expect(
    screen
      .getAllByRole("link")
      .some((link) => link.getAttribute("href") === "/ar/search?group=" + group + "&page=3"),
  ).toBe(true);
});
