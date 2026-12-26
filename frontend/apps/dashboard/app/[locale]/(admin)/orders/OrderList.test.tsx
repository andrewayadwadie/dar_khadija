import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { OrderList } from "./OrderList";
import { showOrders } from "./test-providers";

const { replace, push } = vi.hoisted(() => ({ replace: vi.fn(), push: vi.fn() }));
vi.mock("next/navigation", () => ({
  usePathname: () => "/ar/orders",
  useSearchParams: () => new URLSearchParams("governorateId=1"),
  useRouter: () => ({ replace, push }),
}));

function open(state: "rows" | "empty" | "failed", isBlocked = false) {
  const searches: unknown[] = [];
  showOrders(<OrderList />, async (request) => {
    const path = new URL(request.url).pathname;
    if (path.endsWith("/counts")) {
      return Response.json({ byStatus: { Pending: 12, Confirmed: 2 }, late: 3, newestId: 1 });
    }
    if (path.endsWith("/governorates"))
      return Response.json([{ id: 1, nameAr: "القاهرة", nameEn: "Cairo" }]);
    if (path.endsWith("/search")) {
      expect(new URL(request.url).search).toBe("");
      searches.push(await request.json());
      if (state === "failed") return Response.json({}, { status: 400 });
      return Response.json({
        items:
          state === "empty"
            ? []
            : [
                {
                  id: 1,
                  number: "DK-261223-0042",
                  status: "Pending",
                  isLate: true,
                  placedAt: "2026-12-23T10:00:00Z",
                  customerName: "سلمى",
                  recipientName: "سلمى",
                  recipientPhone: "+201001234567",
                  governorateNameAr: "القاهرة",
                  governorateNameEn: "Cairo",
                  total: 550,
                  customer: { id: 5, isBlocked },
                },
              ],
        total: state === "empty" ? 0 : 1,
        page: 1,
        pageSize: 24,
      });
    }
    throw new Error(request.url);
  });
  return searches;
}

it("renders counts, links and late badges, and keeps the phone in the POST body", async () => {
  const searches = open("rows");
  const link = await screen.findByRole("link", { name: "DK-261223-0042" });
  expect(link).toHaveAttribute("href", "/ar/orders/1");
  const row = link.closest("tr");
  if (!row) throw new Error("The order link must be in the table");
  expect(within(row).getByText("متأخر")).toBeVisible();
  expect(await screen.findByRole("button", { name: /بانتظار التأكيد ١٢/ })).toBeVisible();
  const search = screen.getByRole("searchbox");
  fireEvent.change(search, { target: { value: "01001234567" } });
  fireEvent.keyDown(search, { key: "Enter" });
  await waitFor(() =>
    expect(searches).toContainEqual(
      expect.objectContaining({ q: "01001234567", governorateId: 1 }),
    ),
  );
  fireEvent.click(screen.getByRole("button", { name: /بانتظار التأكيد ١٢/ }));
  expect(push).toHaveBeenCalledWith("/ar/orders?status=Pending&governorateId=1", { scroll: false });
  expect(JSON.stringify([push.mock.calls, replace.mock.calls])).not.toContain("01001234567");
});

it("marks the order of a blocked customer beside her name", async () => {
  open("rows", true);
  const link = await screen.findByRole("link", { name: "DK-261223-0042" });
  const badge = within(link.closest("tr") as HTMLElement).getByText("محظورة");
  expect(badge.parentElement).toHaveTextContent("سلمى");
});

it("does not mark the order of one who is not blocked", async () => {
  open("rows");
  await screen.findByRole("link", { name: "DK-261223-0042" });
  expect(screen.queryByText("محظورة")).not.toBeInTheDocument();
});

it("gives an empty result a clear message", async () => {
  open("empty");
  expect(await screen.findByText("لا توجد طلبات مطابقة")).toBeVisible();
});

it("offers to retry a failed search", async () => {
  open("failed");
  expect(await screen.findByRole("alert")).toBeVisible();
  expect(screen.getByRole("button", { name: "إعادة المحاولة" })).toBeVisible();
});
