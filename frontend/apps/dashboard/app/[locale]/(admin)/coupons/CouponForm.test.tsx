import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import messages from "../../../../../../packages/i18n/src/messages/ar.json";
import { showOrders as show } from "../orders/test-providers";
import { CouponForm } from "./CouponForm";

const { push } = vi.hoisted(() => ({ push: vi.fn() }));
vi.mock("next/navigation", () => ({
  usePathname: () => "/ar/coupons/new",
  useRouter: () => ({ push, replace: vi.fn() }),
}));
beforeEach(() => void push.mockClear());

const t = messages.dashboard.coupons;
const category = { id: 3, nameAr: "فساتين", nameEn: "Dresses", children: [] };

/** Answers the form's calls; `create` decides what saving gives. */
function open(create: (body: Record<string, unknown>) => Response = saved) {
  const sent: Record<string, unknown>[] = [];
  show(<CouponForm />, async (request) => {
    const { pathname } = new URL(request.url);
    if (pathname.endsWith("/coupons/new-code")) return Response.json({ code: "DK-7KQ4M2" });
    if (pathname.endsWith("/categories")) return Response.json([category]);
    if (pathname.endsWith("/customers/search"))
      return Response.json([{ id: 5, name: "منى أحمد", phone: "+201001234567" }]);
    if (pathname.endsWith("/coupons") && request.method === "POST") {
      const body = (await request.json()) as Record<string, unknown>;
      sent.push(body);
      return create(body);
    }
    throw new Error(`${request.method} ${request.url}`);
  });
  return sent;
}

const saved = (body: Record<string, unknown>) =>
  Response.json(
    {
      codePrefix: null,
      codesCount: 1,
      ...body,
      id: 7,
      categories: [],
      products: [],
      excludedProducts: [],
      customers: [],
      version: "00000000000007D1",
    },
    { status: 201 },
  );
const problem = (status: number, code: string, errors: Record<string, string[]>) =>
  Response.json({ title: code, status, code, errors, traceId: "x" }, { status });

const field = (name: string | RegExp) => screen.getByRole("textbox", { name });
const save = () => fireEvent.click(screen.getByRole("button", { name: t.form.save }));
const fill = (name: string, value: string) => fireEvent.change(field(name), { target: { value } });

describe("the fields follow her choices", () => {
  it("shows a value and a maximum only where the type has them", async () => {
    open();
    expect(field(t.form.percentage)).toBeInTheDocument();
    expect(field(t.form.maxDiscount)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("radio", { name: t.types.FixedAmount }));
    expect(field(t.form.amount)).toBeInTheDocument();
    expect(screen.queryByRole("textbox", { name: t.form.maxDiscount })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("radio", { name: t.types.FreeShipping }));
    expect(screen.queryByRole("textbox", { name: t.form.amount })).not.toBeInTheDocument();
    expect(screen.getByText(t.form.freeShippingNote)).toBeInTheDocument();
  });

  it("shows the picker of the scope", async () => {
    open();
    const excluded = () => screen.queryByRole("combobox", { name: t.form.excludedProducts });
    expect(excluded()).toBeInTheDocument();
    fireEvent.click(screen.getByRole("radio", { name: t.scopes.Categories }));
    expect(await screen.findByRole("checkbox", { name: "فساتين" })).toBeInTheDocument();
    expect(excluded()).toBeInTheDocument();
    fireEvent.click(screen.getByRole("radio", { name: t.scopes.Products }));
    expect(screen.getByRole("combobox", { name: t.form.chosenProducts })).toBeInTheDocument();
    expect(excluded()).not.toBeInTheDocument();
  });
});

it("fills in a free code", async () => {
  open();
  fireEvent.click(screen.getByRole("button", { name: t.form.generate }));
  await waitFor(() => expect(field(t.form.code)).toHaveValue("DK-7KQ4M2"));
  expect(field(t.form.code)).toHaveAttribute("dir", "ltr");
  expect(screen.getByText("تم إنشاء الكود DK-7KQ4M2")).toBeInTheDocument();
});

it("saves the coupon and goes to the list", async () => {
  const sent = open();
  fill(t.form.code, "eid20");
  fireEvent.blur(field(t.form.code));
  expect(field(t.form.code)).toHaveValue("EID20");
  fill(t.form.name, "عيد الفطر");
  fill(t.form.percentage, "٢٠");
  fireEvent.change(screen.getByLabelText(t.form.startsAt), {
    target: { value: "2026-04-01T00:00" },
  });
  expect(screen.getByTestId("coupon-summary")).toHaveTextContent(/^خصم ٢٠٪ على كل المنتجات،/);
  save();
  await waitFor(() => expect(push).toHaveBeenCalledExactlyOnceWith("/ar/coupons"));
  expect(sent).toEqual([
    expect.objectContaining({
      code: "EID20",
      name: "عيد الفطر",
      type: "Percentage",
      value: 20,
      startsAt: "2026-03-31T22:00:00.000Z",
      endsAt: null,
      perCustomerLimit: 1,
      scope: "All",
      isActive: true,
    }),
  ]);
  expect(await screen.findByText("حُفظ الكوبون EID20.")).toBeInTheDocument();
});

it("sends nothing with a mistake, counts them and goes to the first", async () => {
  const sent = open();
  fill(t.form.percentage, "120");
  fireEvent.click(screen.getByRole("radio", { name: t.scopes.Categories }));
  save();
  expect(await screen.findByText(t.errors.percentage)).toBeInTheDocument();
  expect(field(t.form.code)).toHaveFocus();
  expect(field(t.form.code)).toHaveAccessibleDescription(t.errors.codeNeeded);
  expect(screen.getByText(t.errors.categoryNeeded)).toBeInTheDocument();
  // Code, name, value and categories.
  expect(within(screen.getByRole("alert")).getByText(/٤|4/)).toBeInTheDocument();
  expect(sent).toEqual([]);
  // A type without a value has no mistake in it.
  fireEvent.click(screen.getByRole("radio", { name: t.types.FreeShipping }));
  await waitFor(() => expect(screen.queryByText(t.errors.percentage)).not.toBeInTheDocument());
});

it("opens the language that has the mistake", async () => {
  open();
  fill(t.form.code, "EID20");
  fill(t.form.name, "عيد");
  fill(t.form.percentage, "20");
  fill(t.form.titleText, "عيد سعيد");
  save();
  expect(await screen.findByText(t.errors.bothLanguages)).toBeInTheDocument();
  expect(screen.getByRole("tab", { name: /English/ })).toHaveAttribute("aria-selected", "true");
  expect(field(t.form.titleText)).toHaveFocus();
});

describe("a batch of codes", () => {
  const many = () => fireEvent.click(screen.getByRole("radio", { name: t.form.codesKinds.Many }));

  it("asks for a prefix and a number instead of a code and a limit", async () => {
    const sent = open();
    expect(field(t.form.usageLimit)).toBeInTheDocument();
    many();
    expect(screen.queryByRole("button", { name: t.form.generate })).not.toBeInTheDocument();
    expect(screen.queryByRole("textbox", { name: t.form.usageLimit })).not.toBeInTheDocument();
    fill(t.form.codePrefix, "rmd");
    fireEvent.blur(field(t.form.codePrefix));
    expect(field(t.form.codePrefix)).toHaveValue("RMD");
    fill(t.form.codesCount, "٥٠");
    fill(t.form.name, "حملة رمضان");
    fill(t.form.percentage, "20");
    expect(screen.getByTestId("coupon-summary")).toHaveTextContent("بـ٥٠ كوداً، كل كود لمرة واحدة.");
    save();
    // Its codes are in the report.
    await waitFor(() => expect(push).toHaveBeenCalledExactlyOnceWith("/ar/coupons/7/report"));
    expect(sent).toEqual([
      expect.objectContaining({ code: null, codePrefix: "RMD", codesCount: 50, usageLimit: null }),
    ]);
    expect(await screen.findByText("تم إنشاء ٥٠ كوداً.")).toBeInTheDocument();
  });

  it("goes to the first mistake, and forgets it with the other choice", async () => {
    const sent = open();
    many();
    fill(t.form.name, "حملة");
    fill(t.form.percentage, "20");
    fill(t.form.codesCount, "1001");
    save();
    expect(await screen.findByText(t.errors.prefixFormat)).toBeInTheDocument();
    expect(field(t.form.codePrefix)).toHaveFocus();
    expect(field(t.form.codesCount)).toHaveAccessibleDescription("اكتبي رقماً من ١ إلى ١٬٠٠٠.");
    expect(sent).toEqual([]);
    fireEvent.click(screen.getByRole("radio", { name: t.form.codesKinds.One }));
    many();
    await waitFor(() => expect(screen.queryByText(t.errors.prefixFormat)).not.toBeInTheDocument());
  });
});

describe("chosen customers", () => {
  const chosen = () =>
    fireEvent.click(screen.getByRole("radio", { name: t.form.audiences.Chosen }));

  it("sends the ones she found", async () => {
    const sent = open();
    expect(screen.getByRole("radio", { name: t.form.audiences.All })).toBeChecked();
    chosen();
    await userEvent.type(screen.getByRole("combobox", { name: t.form.chosenCustomers }), "منى");
    fireEvent.click(await screen.findByRole("option", { name: /منى أحمد/ }));
    fill(t.form.code, "SORRY");
    fill(t.form.name, "اعتذار");
    fill(t.form.percentage, "20");
    expect(screen.getByTestId("coupon-summary")).toHaveTextContent("لعميلة محددة");
    save();
    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0]).toMatchObject({ onlyChosenCustomers: true, customerIds: [5] });
  });

  it("asks for at least one", async () => {
    const sent = open();
    fill(t.form.code, "SORRY");
    fill(t.form.name, "اعتذار");
    fill(t.form.percentage, "20");
    chosen();
    save();
    const picker = screen.getByRole("combobox", { name: t.form.chosenCustomers });
    await waitFor(() => expect(picker).toHaveAccessibleDescription(t.errors.customerNeeded));
    expect(picker).toHaveFocus();
    expect(sent).toEqual([]);
  });
});

describe("what the server refuses", () => {
  const ready = () => {
    fill(t.form.code, "EID20");
    fill(t.form.name, "عيد");
    fill(t.form.percentage, "20");
  };

  it("says that the code is taken, at the code", async () => {
    open(() => problem(409, "COUPON_CODE_TAKEN", { code: ["Taken."] }));
    ready();
    save();
    expect(await screen.findByText("الكود مستخدم بالفعل.")).toBeInTheDocument();
    expect(field(t.form.code)).toHaveFocus();
    expect(push).not.toHaveBeenCalled();
  });

  it("shows any other field in its place, by the form's name for it", async () => {
    open(() => problem(400, "VALIDATION_FAILED", { excludedProductIds: ["No such product."] }));
    ready();
    save();
    const picker = await screen.findByRole("combobox", { name: t.form.excludedProducts });
    await waitFor(() => expect(picker).toHaveAttribute("aria-invalid", "true"));
    expect(picker).toHaveFocus();
  });
});

it("keeps what she typed when the save fails", async () => {
  open(() => Response.json({}, { status: 500 }));
  await userEvent.type(field(t.form.name), "عيد");
  fill(t.form.code, "EID20");
  fill(t.form.percentage, "20");
  save();
  expect(await screen.findByRole("alert")).toBeInTheDocument();
  expect(field(t.form.name)).toHaveValue("عيد");
  expect(push).not.toHaveBeenCalled();
});
