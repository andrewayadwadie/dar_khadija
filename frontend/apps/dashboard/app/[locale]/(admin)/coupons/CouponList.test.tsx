import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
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
  discountTotal: 2400,
  revenue: 9600,
  version: "00000000000007D1",
  ...more,
});

/** `answer` takes what is not the list itself. */
function open(items: object[] | "failed", answer?: (request: Request) => Promise<Response>) {
  const asked: URLSearchParams[] = [];
  show(<CouponList />, async (request) => {
    const url = new URL(request.url);
    if (request.method !== "GET" || !url.pathname.endsWith("/coupons")) {
      if (!answer) throw new Error(`${request.method} ${request.url}`);
      return answer(request);
    }
    asked.push(url.searchParams);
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
  expect(eid.getByText(/^٢٬٤٠٠\sج.م$/)).toBeInTheDocument();
  expect(eid.getByText(/^٩٬٦٠٠\sج.م$/)).toBeInTheDocument();
  expect(eid.getByRole("link", { name: "عيد الفطر" })).toHaveAttribute("href", "/ar/coupons/1");

  const hello = await rowOf("ترحيب");
  expect(hello.getByText(/^١٥٠\sج.م$/)).toBeInTheDocument();
  expect(hello.getByText("مجدول")).toBeInTheDocument();
  expect(hello.getByText(t.noEnd)).toBeInTheDocument();
  expect(hello.getByText(t.noLimit)).toBeInTheDocument();
  expect((await rowOf("توصيل")).getByText("شحن مجاني")).toBeInTheDocument();
});

it("shows a batch by its prefix, with a use for each of its codes", async () => {
  open([row({ code: null, codePrefix: "RMD", codesCount: 50, uses: 3, usageLimit: null })]);
  const batch = await rowOf("عيد الفطر");
  expect(batch.getByText("RMD-…")).toHaveAttribute("dir", "ltr");
  expect(batch.getByText("٥٠ كوداً")).toBeInTheDocument();
  expect(batch.getByText("٣ من ٥٠")).toBeInTheDocument();
  expect(batch.queryByRole("button", { name: /نسخ الكود/ })).not.toBeInTheDocument();
});

it("asks for what the address says", async () => {
  address.query = "q=EID&status=Archived&type=FreeShipping&sort=MostUsed&page=2";
  const asked = open([]);
  expect(await screen.findByText(t.empty)).toBeInTheDocument();
  expect(Object.fromEntries(asked[0] ?? [])).toEqual({
    q: "EID",
    status: "Archived",
    type: "FreeShipping",
    sort: "MostUsed",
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

it("filters by type and sorts at once", async () => {
  address.query = "status=Active&page=3";
  open([row({})]);
  await rowOf("عيد الفطر");
  const choose = (name: string, value: string) =>
    fireEvent.change(screen.getByRole("combobox", { name }), { target: { value } });
  choose(t.typeFilter, "FixedAmount");
  expect(replace).toHaveBeenLastCalledWith("/ar/coupons?status=Active&type=FixedAmount", {
    scroll: false,
  });
  choose(t.sort, "EndsSoon");
  expect(replace).toHaveBeenLastCalledWith("/ar/coupons?status=Active&sort=EndsSoon", {
    scroll: false,
  });
});

const problem = (code: string) =>
  Response.json({ title: code, status: 409, code, errors: {}, traceId: "x" }, { status: 409 });

describe("the switch in a row", () => {
  it("sends the version that she saw, and reads the list again", async () => {
    const sent: unknown[] = [];
    const items = [row({})];
    const asked = open(items, async (request) => {
      expect(`${request.method} ${new URL(request.url).pathname}`).toBe(
        "PATCH /api/v1/admin/coupons/1/active",
      );
      sent.push(await request.json());
      items[0] = row({ isActive: false, status: "Disabled", version: "00000000000007D2" });
      return Response.json({});
    });
    const flip = (await rowOf("عيد الفطر")).getByRole("switch", { name: "تفعيل عيد الفطر" });
    expect(flip).toBeChecked();
    flip.focus();
    fireEvent.click(flip);
    // It moves at once and stays there while the change is on its way, and so does the focus.
    expect(flip).toHaveAttribute("aria-disabled", "true");
    expect(flip).not.toBeChecked();
    fireEvent.click(flip);
    expect(flip).not.toBeChecked();
    expect(flip).toBeEnabled();
    expect(flip).toHaveFocus();
    expect(await screen.findByText("تم إيقاف عيد الفطر.")).toBeInTheDocument();
    expect(sent).toEqual([{ isActive: false, version: "00000000000007D1" }]);
    await waitFor(() => expect(flip).not.toBeChecked());
    expect(asked).toHaveLength(2);
    expect((await rowOf("عيد الفطر")).getByText("موقوف")).toBeInTheDocument();
  });

  it("says that a colleague was faster, and shows what is saved now", async () => {
    const asked = open([row({})], async () => problem("CONCURRENCY_CONFLICT"));
    const flip = (await rowOf("عيد الفطر")).getByRole("switch");
    fireEvent.click(flip);
    expect(
      await screen.findByText(messages.dashboard.errors.CONCURRENCY_CONFLICT),
    ).toBeInTheDocument();
    await waitFor(() => expect(asked).toHaveLength(2));
    await waitFor(() => expect(flip).toBeChecked());
  });

  it("is not there for an archived coupon", async () => {
    open([row({ status: "Archived", isActive: false })]);
    expect((await rowOf("عيد الفطر")).queryByRole("switch")).not.toBeInTheDocument();
  });
});

describe("the menu of a row", () => {
  // The browser opens the list; here it is always there, but not in the accessibility tree.
  const entries = async () =>
    (await rowOf("عيد الفطر"))
      .getAllByRole("listitem", { hidden: true })
      .map((entry) => [entry.textContent, entry.querySelector("a")?.getAttribute("href")]);

  it("leads to editing, a copy and the report", async () => {
    open([row({})]);
    expect(await entries()).toEqual([
      ["تعديل", "/ar/coupons/1"],
      ["عمل نسخة", "/ar/coupons/new?from=1"],
      ["التقرير", "/ar/coupons/1/report"],
      ["حذف", undefined],
    ]);
  });

  it("does not offer to change an archived coupon", async () => {
    open([row({ status: "Archived", isActive: false })]);
    expect((await entries()).map(([label]) => label)).toEqual(["عرض", "عمل نسخة", "التقرير"]);
  });
});

describe("deleting", () => {
  /** The dialog reads the coupon itself: the list does not count a cancelled order. */
  function openWith(isUsed: boolean, remove: () => Response) {
    const calls: string[] = [];
    const asked = open([row({ uses: 0 })], async (request) => {
      calls.push(`${request.method} ${new URL(request.url).pathname}`);
      return request.method === "DELETE" ? remove() : Response.json({ id: 1, isUsed });
    });
    return { asked, calls };
  }
  const start = async () =>
    userEvent.click((await rowOf("عيد الفطر")).getByRole("button", { name: "حذف", hidden: true }));

  it("says that an unused coupon goes for good", async () => {
    const { asked, calls } = openWith(false, () => Response.json({ result: "Deleted" }));
    await start();
    const dialog = within(await screen.findByRole("dialog", { name: "حذف عيد الفطر؟" }));
    expect(await dialog.findByText(t.remove.unused)).toBeInTheDocument();
    expect(calls).toEqual(["GET /api/v1/admin/coupons/1"]);
    fireEvent.click(dialog.getByRole("button", { name: t.remove.delete }));
    expect(await screen.findByText("حُذف عيد الفطر.")).toBeInTheDocument();
    expect(calls).toContain("DELETE /api/v1/admin/coupons/1");
    await waitFor(() => expect(asked).toHaveLength(2));
  });

  it("says that a used one is archived", async () => {
    openWith(true, () => Response.json({ result: "Archived" }));
    await start();
    expect(await screen.findByText(t.remove.used)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: t.remove.archive }));
    expect(await screen.findByText("أُرشف عيد الفطر.")).toBeInTheDocument();
  });

  it("stays open and says why when it is refused", async () => {
    openWith(false, () => problem("COUPON_ARCHIVED"));
    await start();
    fireEvent.click(await screen.findByRole("button", { name: t.remove.delete }));
    const dialog = within(screen.getByRole("dialog"));
    expect(await dialog.findByText(messages.dashboard.errors.COUPON_ARCHIVED)).toBeInTheDocument();
  });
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
