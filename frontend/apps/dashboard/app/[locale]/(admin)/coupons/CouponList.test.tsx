import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import messages from "../../../../../../packages/i18n/src/messages/ar.json";
import { showOrders as show } from "../orders/test-providers";
import { CouponList } from "./CouponList";

const { push, replace, address } = vi.hoisted(() => ({
  push: vi.fn(),
  replace: vi.fn(),
  address: { query: "" },
}));
vi.mock("next/navigation", () => ({
  usePathname: () => "/ar/coupons",
  useSearchParams: () => new URLSearchParams(address.query),
  useRouter: () => ({ push, replace }),
}));

const t = messages.dashboard.coupons;

beforeEach(() => {
  vi.useFakeTimers({ now: new Date("2026-04-02T10:00:00Z"), toFake: ["Date"] });
  address.query = "";
  push.mockClear();
  replace.mockClear();
});
afterEach(() => void vi.useRealTimers());

const row = (more: object) => ({
  id: 1,
  name: "عيد الفطر",
  code: "EID20",
  codePrefix: null,
  codesCount: 1,
  type: "Percentage",
  value: 20,
  maxDiscount: 300,
  status: "Active",
  isActive: true,
  startsAt: "2026-03-31T22:00:00Z",
  endsAt: "2026-04-05T21:59:00Z",
  uses: 12,
  usageLimit: 500,
  version: "AAE=",
  ...more,
});

function open(items: object[] | "failed") {
  const asked: URLSearchParams[] = [];
  show(<CouponList />, async (request) => {
    asked.push(new URL(request.url).searchParams);
    if (items === "failed") return Response.json({}, { status: 400 });
    return Response.json({ items, page: 1, pageSize: 24, total: items.length });
  });
  return asked;
}

async function rowOf(name: string) {
  const found = (await screen.findByText(name)).closest("tr");
  if (!found) throw new Error("The coupon must be in the table");
  return within(found);
}

it("shows what each coupon gives, when it works and how often it was used", async () => {
  open([
    row({}),
    row({
      id: 2,
      name: "ترحيب",
      code: "HELLO",
      type: "FixedAmount",
      value: 150,
      maxDiscount: null,
      status: "Scheduled",
      endsAt: null,
      uses: 0,
      usageLimit: null,
    }),
    row({
      id: 3,
      name: "توصيل",
      code: "SHIP",
      type: "FreeShipping",
      value: null,
      maxDiscount: null,
    }),
  ]);
  const eid = await rowOf("عيد الفطر");
  expect(eid.getByText("EID20")).toHaveAttribute("dir", "ltr");
  expect(eid.getByRole("button", { name: "نسخ الكود EID20" })).toBeInTheDocument();
  expect(eid.getByText(/٢٠٪ حتى ٣٠٠\sج.م/)).toBeInTheDocument();
  expect(eid.getByText("سارٍ")).toBeInTheDocument();
  expect(eid.getByText("من ١ أبريل إلى ٥ أبريل")).toBeInTheDocument();
  expect(eid.getByText("١٢ من ٥٠٠")).toBeInTheDocument();

  const hello = await rowOf("ترحيب");
  expect(hello.getByText(/^١٥٠\sج.م$/)).toBeInTheDocument();
  expect(hello.getByText("مجدول")).toBeInTheDocument();
  expect(hello.getByText(t.noEnd)).toBeInTheDocument();
  expect(hello.getByText(t.noLimit)).toBeInTheDocument();
  expect((await rowOf("توصيل")).getByText("شحن مجاني")).toBeInTheDocument();
});

it("asks for what the address says", async () => {
  address.query = "q=EID&status=Archived&page=2";
  const asked = open([]);
  expect(await screen.findByText(t.empty)).toBeInTheDocument();
  expect(Object.fromEntries(asked[0] ?? [])).toEqual({
    q: "EID",
    status: "Archived",
    page: "2",
    pageSize: "24",
  });
  expect(screen.getByRole("button", { name: "مؤرشف" })).toHaveAttribute("aria-pressed", "true");
});

it("follows a chip at once and the search on Enter", async () => {
  open([row({})]);
  await rowOf("عيد الفطر");
  fireEvent.click(screen.getByRole("button", { name: "منتهٍ" }));
  expect(push).toHaveBeenCalledWith("/ar/coupons?status=Expired");
  const search = screen.getByRole("searchbox");
  fireEvent.change(search, { target: { value: "hello" } });
  fireEvent.keyDown(search, { key: "Enter" });
  expect(replace).toHaveBeenCalledWith("/ar/coupons?q=hello", { scroll: false });
});

it("leads a shop without coupons to its first one", async () => {
  open([]);
  expect(await screen.findByText(t.emptyFirst)).toBeInTheDocument();
  expect(screen.getByRole("link", { name: t.new })).toHaveAttribute("href", "/ar/coupons/new");
});

it("offers to load the list again", async () => {
  open("failed");
  await waitFor(() =>
    expect(screen.getByRole("button", { name: "إعادة المحاولة" })).toBeInTheDocument(),
  );
});
