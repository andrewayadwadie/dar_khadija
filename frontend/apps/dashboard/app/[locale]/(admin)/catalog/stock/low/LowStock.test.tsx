import { ApiProvider } from "@dar-khadija/api-client";
import { LocaleProvider } from "@dar-khadija/ui";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import type { ReactNode } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import messages from "../../../../../../../../packages/i18n/src/messages/ar.json";
import { standInForLayout } from "@/components/editor/testing";
import { ToastProvider } from "@/components/ToastProvider";
import { ReadOnlyForTests } from "@/lib/write-access";
import { LowStock } from "./LowStock";

const t = messages.dashboard.catalog.lowStock;
const tStock = messages.dashboard.catalog.stock;

vi.mock("next/navigation", () => ({
  usePathname: () => "/ar/catalog/stock/low",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

const item = (variantId: number, stockQuantity: number, extra = {}) => ({
  variantId,
  productId: 7,
  productNameAr: "فستان سهرة ستان",
  productNameEn: null,
  productStatus: "Active",
  sku: `DK-7-${variantId}`,
  colorId: 1,
  colorNameAr: "وردي",
  colorNameEn: "Rose",
  sizeId: 2,
  sizeCode: "M",
  stockQuantity,
  ...extra,
});

let items: ReturnType<typeof item>[];
let requests: { method: string; path: string; body: unknown }[];

async function answer(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const body = request.method === "GET" ? undefined : await request.json().catch(() => undefined);
  const key = `${request.method} ${url.pathname}`;
  requests.push({ method: request.method, path: url.pathname, body });
  if (key === "GET /api/v1/admin/stock/low") {
    return Response.json({ items, page: 1, pageSize: 24, total: items.length });
  }
  if (key === "GET /api/v1/settings/public") return Response.json({ lowStockThreshold: 5 });
  const adjusted = /^POST \/api\/v1\/admin\/variants\/(\d+)\/stock-adjust$/.exec(key);
  if (adjusted) {
    const id = Number(adjusted[1]);
    const change = (body as { change: number }).change;
    const stockQuantity =
      (items.find((each) => each.variantId === id)?.stockQuantity ?? 0) + change;
    items = items.filter((each) => each.variantId !== id);
    return Response.json({
      variantId: id,
      productId: 7,
      stockQuantity,
      movement: {
        id: 1,
        change,
        quantityAfter: stockQuantity,
        reason: "Restock",
        note: null,
        orderId: null,
        adminUserId: 1,
        adminName: "ندى السيد",
        createdAt: "2026-12-20T10:00:00Z",
      },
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
            {wrap(<LowStock />)}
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
  items = [item(70, 0), item(71, 2, { colorNameAr: "أسود", productStatus: "Draft" })];
  requests = [];
});

afterEach(() => {
  vi.unstubAllGlobals();
});

it("lists low and out-of-stock variants with SKU, a badge and a link to the history", async () => {
  show();
  await screen.findByText("DK-7-70");
  const table = screen.getByRole("table");
  const [, out, low] = await within(table).findAllByRole("row");

  expect(out).toHaveTextContent("وردي · M");
  expect(out).toHaveTextContent("DK-7-70");
  expect(out).toHaveTextContent(messages.dashboard.catalog.products.out);
  expect(low).toHaveTextContent(messages.dashboard.catalog.products.statuses.Draft);
  expect(within(out as HTMLElement).getByRole("link", { name: /السجل/ })).toHaveAttribute(
    "href",
    "/ar/catalog/products/7/stock?variant=70",
  );
});

it("restocks from the list, and the variant leaves it", async () => {
  const user = userEvent.setup();
  show();
  await screen.findByText("DK-7-70");
  const table = screen.getByRole("table");
  const [, out] = await within(table).findAllByRole("row");
  await user.click(within(out as HTMLElement).getByRole("button", { name: /تعديل المخزون/ }));

  const dialog = await screen.findByRole("dialog");
  await user.type(within(dialog).getByLabelText(tStock.adjust.quantity), "10");
  await user.click(within(dialog).getByRole("button", { name: tStock.adjust.save }));

  await waitFor(() =>
    expect(requests).toContainEqual({
      method: "POST",
      path: "/api/v1/admin/variants/70/stock-adjust",
      body: { change: 10, reason: "Restock", note: null },
    }),
  );
  await waitFor(() => expect(within(table).getAllByRole("row")).toHaveLength(2));
});

it("lets a read-only admin see the list but not adjust", async () => {
  show({ readOnly: true });
  await screen.findAllByText("وردي · M");
  expect(screen.queryByRole("button", { name: /تعديل المخزون/ })).not.toBeInTheDocument();
  expect(screen.getAllByRole("link", { name: /السجل/ })).toHaveLength(2);
});

it("says so when nothing is low", async () => {
  items = [];
  show();
  expect(await screen.findByText(t.empty)).toBeInTheDocument();
});
