import { ApiProvider } from "@dar-khadija/api-client";
import { LocaleProvider } from "@dar-khadija/ui";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import type { ReactNode } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import messages from "../../../../../../../../../packages/i18n/src/messages/ar.json";
import { standInForLayout } from "@/components/editor/testing";
import { ToastProvider } from "@/components/ToastProvider";
import { ReadOnlyForTests } from "@/lib/write-access";
import { ProductStock } from "./ProductStock";

const t = messages.dashboard.catalog.stock;

let search = new URLSearchParams();
vi.mock("next/navigation", () => ({
  usePathname: () => "/ar/catalog/products/7/stock",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => search,
}));

const lookup = (id: number, nameAr: string, code: string | null = null) => ({
  id,
  nameAr,
  nameEn: nameAr,
  slug: null,
  isActive: true,
  displayOrder: id,
  hex: null,
  minAge: null,
  maxAge: null,
  code,
  group: null,
  productCount: 1,
});

const movement = (id: number, change: number, quantityAfter: number, extra = {}) => ({
  id,
  change,
  quantityAfter,
  reason: "Restock",
  note: null,
  orderId: null,
  adminUserId: 1,
  adminName: "ندى السيد",
  createdAt: "2026-12-18T10:00:00Z",
  ...extra,
});

let stock: number;
let requests: { method: string; path: string; body: unknown }[];

async function answer(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const body = request.method === "GET" ? undefined : await request.json().catch(() => undefined);
  const key = `${request.method} ${url.pathname}`;
  requests.push({ method: request.method, path: url.pathname + url.search, body });
  if (key === "GET /api/v1/admin/products/7") {
    return Response.json({
      id: 7,
      nameAr: "فستان سهرة ستان",
      nameEn: null,
      variants: [
        { id: 70, colorId: 1, sizeId: 2, sku: "DK-7-BLK-M", stockQuantity: stock, isActive: true },
        { id: 71, colorId: 1, sizeId: 3, sku: "DK-7-BLK-L", stockQuantity: 0, isActive: true },
      ],
    });
  }
  if (key === "GET /api/v1/admin/lookups/colors") return Response.json([lookup(1, "أسود")]);
  if (key === "GET /api/v1/admin/lookups/sizes") {
    return Response.json([lookup(2, "متوسط", "M"), lookup(3, "كبير", "L")]);
  }
  if (key === "GET /api/v1/settings/public") return Response.json({ lowStockThreshold: 5 });
  if (key === "GET /api/v1/admin/variants/70/stock-history") {
    return Response.json({
      items: [
        movement(2, -1, 3, { reason: "Order", orderId: 1012, adminUserId: null, adminName: null }),
        movement(1, 4, 4, { note: "أول توريد" }),
      ],
      page: 1,
      pageSize: 24,
      total: 2,
    });
  }
  if (key === "GET /api/v1/admin/variants/71/stock-history") {
    return Response.json({ items: [], page: 1, pageSize: 24, total: 0 });
  }
  if (key === "POST /api/v1/admin/variants/70/stock-adjust") {
    const { change, reason, note } = body as { change: number; reason: string; note: string };
    if (stock + change < 0) {
      return Response.json(
        { title: "STOCK_NEGATIVE", status: 400, code: "STOCK_NEGATIVE", traceId: "t" },
        { status: 400 },
      );
    }
    stock += change;
    return Response.json({
      variantId: 70,
      productId: 7,
      stockQuantity: stock,
      movement: movement(3, change, stock, { reason, note }),
    });
  }
  return Response.json({});
}

function show({ readOnly = false } = {}) {
  const wrap = (children: ReactNode) =>
    readOnly ? <ReadOnlyForTests>{children}</ReadOnlyForTests> : children;
  render(
    <NextIntlClientProvider locale="ar" messages={messages}>
      <LocaleProvider locale="ar">
        <ToastProvider>
          <ApiProvider baseUrl="https://api.test" fetch={answer}>
            {wrap(<ProductStock productId={7} />)}
          </ApiProvider>
        </ToastProvider>
      </LocaleProvider>
    </NextIntlClientProvider>,
  );
}

beforeEach(() => {
  standInForLayout();
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  stock = 3;
  requests = [];
  search = new URLSearchParams();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

it("shows each variant with its stock and the first one's history, with who made each change", async () => {
  show();
  const variants = await screen.findByRole("list", { name: t.variantsLabel });
  expect(within(variants).getAllByRole("listitem")).toHaveLength(2);
  expect(within(variants).getByRole("link", { current: true })).toHaveTextContent("أسود · M");

  const table = await screen.findByRole("table");
  await within(table).findByText("ندى السيد");
  expect(within(table).getByText(t.automatic)).toBeInTheDocument();
  const [sold] = within(table).getAllByRole("row").slice(1);
  expect(sold).toHaveTextContent(`${t.reasons.Order}`);
  expect(sold).toHaveTextContent(/#\s*1012/);
  expect(sold).toHaveTextContent("−١");
  expect(within(table).getByText("أول توريد")).toBeInTheDocument();
});

it("shows the variant named in the address", async () => {
  search = new URLSearchParams("variant=71");
  show();
  expect(await screen.findByText(t.empty)).toBeInTheDocument();
  expect(requests.some(({ path }) => path.startsWith("/api/v1/admin/variants/71/"))).toBe(true);
});

it("adds stock with a reason and shows before, change and after", async () => {
  const user = userEvent.setup();
  show();
  await user.click(await screen.findByRole("button", { name: t.adjustButton }));
  const dialog = await screen.findByRole("dialog");

  await user.type(within(dialog).getByLabelText(t.adjust.quantity), "10");
  expect(within(dialog).getByText("+١٠")).toBeInTheDocument();
  expect(within(dialog).getByText("١٣")).toBeInTheDocument();
  await user.type(within(dialog).getByLabelText(t.adjust.note), "دفعة ديسمبر");
  await user.click(within(dialog).getByRole("button", { name: t.adjust.save }));

  await waitFor(() =>
    expect(requests).toContainEqual({
      method: "POST",
      path: "/api/v1/admin/variants/70/stock-adjust",
      body: { change: 10, reason: "Restock", note: "دفعة ديسمبر" },
    }),
  );
});

it("refuses to take more than there is, without asking the API", async () => {
  const user = userEvent.setup();
  show();
  await user.click(await screen.findByRole("button", { name: t.adjustButton }));
  const dialog = await screen.findByRole("dialog");

  await user.click(within(dialog).getByRole("radio", { name: t.adjust.remove }));
  expect(within(dialog).getByRole("combobox", { name: t.adjust.reason })).toHaveValue("Damage");
  await user.type(within(dialog).getByLabelText(t.adjust.quantity), "5");
  await user.click(within(dialog).getByRole("button", { name: t.adjust.save }));

  expect(
    await within(dialog).findByText(t.adjust.belowZero.replace("{count}", "٣")),
  ).toBeInTheDocument();
  expect(requests.some(({ method }) => method === "POST")).toBe(false);
});

it("shows the API's refusal when stock changed meanwhile", async () => {
  const user = userEvent.setup();
  show();
  await user.click(await screen.findByRole("button", { name: t.adjustButton }));
  const dialog = await screen.findByRole("dialog");
  // Someone else sold the last pieces after the page loaded.
  stock = 0;
  await user.click(within(dialog).getByRole("radio", { name: t.adjust.remove }));
  await user.type(within(dialog).getByLabelText(t.adjust.quantity), "2");
  await user.click(within(dialog).getByRole("button", { name: t.adjust.save }));
  expect(
    await within(dialog).findByText(messages.dashboard.errors.STOCK_NEGATIVE),
  ).toBeInTheDocument();
});

it("lets a read-only admin look but not adjust", async () => {
  show({ readOnly: true });
  await screen.findByRole("table");
  expect(screen.queryByRole("button", { name: t.adjustButton })).not.toBeInTheDocument();
});
