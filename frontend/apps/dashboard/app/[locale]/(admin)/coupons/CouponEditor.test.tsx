import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import messages from "../../../../../../packages/i18n/src/messages/ar.json";
import { showOrders as show } from "../orders/test-providers";
import type { CouponView } from "./coupon-form";
import { CouponEditor, NewCoupon } from "./CouponEditor";

const { push, address } = vi.hoisted(() => ({ push: vi.fn(), address: { query: "" } }));
vi.mock("next/navigation", () => ({
  usePathname: () => "/ar/coupons/7",
  useSearchParams: () => new URLSearchParams(address.query),
  useRouter: () => ({ push, replace: vi.fn() }),
}));
beforeEach(() => {
  push.mockClear();
  address.query = "";
});

const t = messages.dashboard.coupons;
const tBar = messages.dashboard.store.bar;
const tConflict = messages.dashboard.store.conflict;

const coupon = (more: Partial<CouponView> = {}): CouponView => ({
  id: 7,
  name: "عيد الفطر",
  code: "EID20",
  codePrefix: null,
  codesCount: 1,
  titleAr: null,
  titleEn: null,
  descriptionAr: null,
  descriptionEn: null,
  type: "Percentage",
  value: 20,
  maxDiscount: 300,
  minSubtotal: null,
  minItems: null,
  startsAt: "2026-03-31T22:00:00Z",
  endsAt: null,
  usageLimit: 500,
  perCustomerLimit: 1,
  firstOrderOnly: false,
  excludeSaleItems: false,
  scope: "All",
  categories: [],
  products: [],
  excludedProducts: [],
  onlyChosenCustomers: false,
  customers: [],
  isActive: true,
  status: "Active",
  uses: 0,
  isUsed: false,
  version: "00000000000007D1",
  ...more,
});
const problem = (status: number, code: string, errors: Record<string, string[]> = {}) =>
  Response.json({ title: code, status, code, errors, traceId: "x" }, { status });

/** The API with one coupon; `write` answers a save. */
function open(
  screenToShow: React.ReactNode,
  read: () => CouponView | Response,
  write?: (body: Record<string, unknown>) => Response,
) {
  const sent: { method: string; path: string; body: Record<string, unknown> }[] = [];
  show(screenToShow, async (request) => {
    const { pathname } = new URL(request.url);
    if (pathname.endsWith("/categories")) return Response.json([]);
    if (request.method === "GET" && pathname.endsWith("/coupons/7")) {
      const answer = read();
      return answer instanceof Response ? answer : Response.json(answer);
    }
    if (write && (request.method === "PUT" || request.method === "POST")) {
      const body = (await request.json()) as Record<string, unknown>;
      sent.push({ method: request.method, path: pathname, body });
      return write(body);
    }
    throw new Error(`${request.method} ${request.url}`);
  });
  return sent;
}

const field = (name: string) => screen.getByRole("textbox", { name });
const fill = (name: string, value: string) => fireEvent.change(field(name), { target: { value } });
const save = () => fireEvent.click(screen.getByRole("button", { name: tBar.save }));

describe("changing a coupon", () => {
  it("opens it filled in, and saves under the version she read", async () => {
    let current = coupon();
    const sent = open(
      <CouponEditor id={7} />,
      () => current,
      () => {
        current = coupon({ name: "عيد الأضحى", version: "00000000000007D2" });
        return Response.json(current);
      },
    );
    expect(await screen.findByRole("textbox", { name: t.form.code })).toHaveValue("EID20");
    expect(field(t.form.percentage)).toHaveValue("20");
    expect(screen.getByLabelText(t.form.startsAt)).toHaveValue("2026-04-01T00:00");
    // One code or many was decided when it was made.
    expect(screen.queryByRole("radio", { name: t.form.codesKinds.Many })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: tBar.save })).toBeDisabled();

    fill(t.form.name, "عيد الأضحى");
    save();
    expect(await screen.findByText("حُفظت تغييرات عيد الأضحى.")).toBeInTheDocument();
    expect(sent).toEqual([
      {
        method: "PUT",
        path: "/api/v1/admin/coupons/7",
        body: expect.objectContaining({
          code: "EID20",
          name: "عيد الأضحى",
          usageLimit: 500,
          version: "00000000000007D1",
        }),
      },
    ]);
    expect(push).not.toHaveBeenCalled();
    await waitFor(() => expect(screen.getByRole("button", { name: tBar.save })).toBeDisabled());
  });

  it("shows the code and the type of a used one as text", async () => {
    open(<CouponEditor id={7} />, () => coupon({ isUsed: true, uses: 3 }));
    expect(await screen.findByText(t.form.used)).toBeInTheDocument();
    expect(screen.getByText("EID20")).toHaveAttribute("dir", "ltr");
    expect(screen.queryByRole("textbox", { name: t.form.code })).not.toBeInTheDocument();
    expect(screen.queryByRole("radio", { name: t.types.FixedAmount })).not.toBeInTheDocument();
    expect(screen.getByText(t.types.Percentage)).toBeInTheDocument();
    // Everything else can still change.
    expect(field(t.form.percentage)).toBeEnabled();
  });

  it("says at the limit that it was used more often", async () => {
    open(
      <CouponEditor id={7} />,
      () => coupon({ isUsed: true, uses: 12 }),
      () => problem(409, "COUPON_LIMIT_BELOW_USES", { usageLimit: ["Too low."] }),
    );
    await screen.findByText(t.form.used);
    fill(t.form.usageLimit, "10");
    save();
    await waitFor(() =>
      expect(field(t.form.usageLimit)).toHaveAccessibleDescription(t.errors.belowUses),
    );
    expect(field(t.form.usageLimit)).toHaveFocus();
  });

  it("never changes the codes of a batch", async () => {
    const sent = open(
      <CouponEditor id={7} />,
      () => coupon({ code: null, codePrefix: "RMD", codesCount: 50, usageLimit: null }),
      () => problem(500, "UNEXPECTED_ERROR"),
    );
    expect(await screen.findByText("RMD")).toHaveAttribute("dir", "ltr");
    expect(screen.getByText("٥٠")).toBeInTheDocument();
    expect(screen.queryByRole("textbox", { name: t.form.usageLimit })).not.toBeInTheDocument();
    fill(t.form.name, "رمضان");
    save();
    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0]?.body).toMatchObject({ code: null, usageLimit: null });
    expect(sent[0]?.body).not.toHaveProperty("codesCount");
  });

  it("only shows an archived one", async () => {
    open(<CouponEditor id={7} />, () =>
      coupon({ status: "Archived", isActive: false, isUsed: true }),
    );
    expect(await screen.findByText(t.form.archivedTitle)).toBeInTheDocument();
    expect(field(t.form.name)).toHaveAttribute("readonly");
    expect(screen.getByRole("switch", { name: t.form.isActive })).toBeDisabled();
    expect(screen.queryByRole("radio")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: tBar.save })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: t.duplicate })).toHaveAttribute(
      "href",
      "/ar/coupons/new?from=7",
    );
  });

  it("names what it applied to and was deleted", async () => {
    const gone = { id: 2, nameAr: "عباية سوداء", nameEn: "Black abaya", isDeleted: true };
    const there = { id: 3, nameAr: "طرحة", nameEn: "Scarf", isDeleted: false };
    open(<CouponEditor id={7} />, () => coupon({ scope: "Products", products: [gone, there] }));
    expect(await screen.findByText(t.form.deletedTitle)).toBeInTheDocument();
    expect(screen.getByText("لم يعد الكوبون ينطبق على: عباية سوداء.")).toBeInTheDocument();
  });

  it("shows what a colleague saved meanwhile, and puts hers on top", async () => {
    let current = coupon();
    const sent = open(
      <CouponEditor id={7} />,
      () => current,
      (body) =>
        body.version === current.version
          ? Response.json(coupon({ ...current, version: "00000000000007D3" }))
          : problem(409, "CONCURRENCY_CONFLICT"),
    );
    await screen.findByRole("textbox", { name: t.form.name });
    fill(t.form.percentage, "25");
    current = coupon({ maxDiscount: 400, version: "00000000000007D2" });
    save();
    const table = within(await screen.findByRole("table"));
    expect(table.getByRole("row", { name: /قيمة الخصم/ })).toHaveTextContent("٢٥٢٠");
    expect(table.getByRole("row", { name: /أقصى خصم/ })).toHaveTextContent(/٣٠٠.*٤٠٠/);

    fireEvent.click(screen.getByRole("button", { name: tConflict.applyMine }));
    await waitFor(() => expect(field(t.form.maxDiscount)).toHaveValue("400"));
    expect(field(t.form.percentage)).toHaveValue("25");
    save();
    await waitFor(() => expect(sent).toHaveLength(2));
    expect(sent[1]?.body).toMatchObject({
      value: 25,
      maxDiscount: 400,
      version: "00000000000007D2",
    });
  });

  it("says when there is no such coupon", async () => {
    open(<CouponEditor id={7} />, () => problem(404, "COUPON_NOT_FOUND"));
    expect(await screen.findByRole("heading", { name: t.form.notFound })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: t.form.back })).toHaveAttribute("href", "/ar/coupons");
  });
});

describe("a copy", () => {
  it("has the rules without the code, and is switched off", async () => {
    address.query = "from=7";
    const sent = open(
      <NewCoupon />,
      () => coupon({ isUsed: true, uses: 3 }),
      () => Response.json(coupon({ id: 8, code: "EID30" }), { status: 201 }),
    );
    expect(await screen.findByRole("textbox", { name: t.form.code })).toHaveValue("");
    expect(screen.getByText(/^نسخة من عيد الفطر\. اكتبي كوداً جديداً/)).toBeInTheDocument();
    expect(field(t.form.maxDiscount)).toHaveValue("300");
    expect(screen.getByRole("switch", { name: t.form.isActive })).not.toBeChecked();
    // The uses of the first coupon lock nothing here.
    expect(screen.getByRole("radio", { name: t.types.FixedAmount })).toBeInTheDocument();
    fill(t.form.code, "EID30");
    fireEvent.click(screen.getByRole("button", { name: t.form.save }));
    await waitFor(() => expect(push).toHaveBeenCalledExactlyOnceWith("/ar/coupons"));
    expect(sent).toEqual([
      {
        method: "POST",
        path: "/api/v1/admin/coupons",
        body: expect.objectContaining({ code: "EID30", maxDiscount: 300, isActive: false }),
      },
    ]);
  });

  it("of a batch keeps the prefix and the number", async () => {
    address.query = "from=7";
    open(<NewCoupon />, () =>
      coupon({ code: null, codePrefix: "RMD", codesCount: 50, usageLimit: null }),
    );
    expect(await screen.findByRole("textbox", { name: t.form.codePrefix })).toHaveValue("RMD");
    expect(field(t.form.codesCount)).toHaveValue("50");
    expect(screen.getByRole("radio", { name: t.form.codesKinds.Many })).toBeChecked();
  });

  it("is an empty form when the address names no coupon", () => {
    address.query = "from=x";
    open(<NewCoupon />, () => coupon());
    expect(field(t.form.name)).toHaveValue("");
    expect(screen.getByRole("switch", { name: t.form.isActive })).toBeChecked();
  });
});
