import { ApiProvider } from "@dar-khadija/api-client";
import { LocaleProvider } from "@dar-khadija/ui";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import type { ReactNode } from "react";
import { beforeEach, expect, it, vi } from "vitest";
import messages from "../../../../../../../packages/i18n/src/messages/ar.json";
import { standInForLayout } from "@/components/editor/testing";
import { ToastProvider } from "@/components/ToastProvider";
import { ReadOnlyForTests } from "@/lib/write-access";
import type { Product } from "./products";
import { ProductList } from "./ProductList";

const t = messages.dashboard.catalog.products;
const address = { query: "" };
const router = { push: vi.fn(), replace: vi.fn() };

vi.mock("next/navigation", () => ({
  usePathname: () => "/ar/catalog/products",
  useSearchParams: () => new URLSearchParams(address.query),
  useRouter: () => router,
}));

const product = (id: number, more: Partial<Product> = {}): Product => ({
  id,
  nameAr: `منتج ${id}`,
  nameEn: `Product ${id}`,
  slug: `product-${id}`,
  status: "Active",
  price: 1250,
  compareAtPrice: null,
  categoryId: 2,
  categoryNameAr: "عبايات",
  categoryNameEn: "Abayas",
  isBestSeller: false,
  stock: 34,
  isLowStock: false,
  variantCount: 8,
  cover: null,
  publishedAt: "2026-12-01T10:00:00Z",
  updatedAt: "2026-12-10T10:00:00Z",
  ...more,
});

const products = [
  product(1, { nameAr: "فستان سهرة ستان", isBestSeller: true, stock: 3, isLowStock: true }),
  product(2, { nameAr: "عباية كريب سادة", status: "Archived" }),
  product(3, { nameAr: "إسدال صلاة", stock: 0, isLowStock: true, status: "Draft" }),
];
const counts: Record<string, number> = {
  all: 124,
  Active: 98,
  Draft: 14,
  Archived: 12,
  Low: 18,
  Out: 7,
};

let requests: { method: string; url: URL; body: unknown }[];
let bulkAnswer: unknown;

async function answer(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const body = request.method === "GET" ? undefined : await request.json().catch(() => undefined);
  requests.push({ method: request.method, url, body });
  if (url.pathname === "/api/v1/admin/categories") {
    return Response.json([
      {
        id: 1,
        nameAr: "فساتين",
        nameEn: "Dresses",
        slug: "dresses",
        imageUrl: null,
        displayOrder: 1,
        showOnHome: true,
        isActive: true,
        children: [
          {
            id: 4,
            nameAr: "سهرة",
            nameEn: "Evening",
            slug: "evening",
            imageUrl: null,
            displayOrder: 1,
            showOnHome: false,
            isActive: true,
            children: [],
          },
        ],
      },
      {
        id: 2,
        nameAr: "عبايات",
        nameEn: "Abayas",
        slug: "abayas",
        imageUrl: null,
        displayOrder: 2,
        showOnHome: true,
        isActive: true,
        children: [],
      },
    ]);
  }
  if (url.pathname === "/api/v1/admin/products/bulk") return Response.json(bulkAnswer);
  if (url.pathname.endsWith("/duplicate"))
    return Response.json({ ...product(99), status: "Draft" });
  const query = url.searchParams;
  if (query.get("pageSize") === "1") {
    const chip = query.get("status") ?? query.get("stock") ?? "all";
    return Response.json({ items: [], page: 1, pageSize: 1, total: counts[chip] });
  }
  return Response.json({
    items: products,
    page: Number(query.get("page") ?? 1),
    pageSize: 24,
    total: 124,
  });
}

function show({ readOnly = false } = {}) {
  const wrap = (children: ReactNode) =>
    readOnly ? <ReadOnlyForTests>{children}</ReadOnlyForTests> : children;
  render(
    <NextIntlClientProvider locale="ar" messages={messages}>
      <LocaleProvider locale="ar">
        <ToastProvider>
          <ApiProvider baseUrl="https://api.test" fetch={answer}>
            {wrap(<ProductList />)}
          </ApiProvider>
        </ToastProvider>
      </LocaleProvider>
    </NextIntlClientProvider>,
  );
}

const row = (name: string) => {
  const cell = screen.getByRole("link", { name });
  const found = cell.closest("tr");
  if (!found) throw new Error(`${name} is not in the table`);
  return found;
};
const listCalls = () =>
  requests.filter(
    ({ url }) =>
      url.pathname === "/api/v1/admin/products" && url.searchParams.get("pageSize") === "24",
  );
const bulkBodies = () =>
  requests.filter(({ url }) => url.pathname.endsWith("/bulk")).map(({ body }) => body);

beforeEach(() => {
  standInForLayout();
  // The page title is revealed when it comes into view; jsdom has nothing to watch with.
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  address.query = "";
  requests = [];
  bulkAnswer = { updated: [], skipped: [] };
  router.push.mockReset();
  router.replace.mockReset();
});

it("lists the products with their category, price, stock and status, and counts each chip", async () => {
  show();
  const evening = row(
    await screen.findByText("فستان سهرة ستان").then((link) => link.textContent ?? ""),
  );
  expect(within(evening).getByText("عبايات")).toBeVisible();
  expect(within(evening).getByText("باقي ٣")).toBeVisible();
  expect(within(evening).getByText(t.statuses.Active)).toBeVisible();
  expect(within(evening).getByRole("img", { name: t.bestSellerMark })).toBeVisible();
  expect(within(evening).getByText("٨ متغيرات")).toBeVisible();
  expect(within(row("إسدال صلاة")).getByText(t.out)).toBeVisible();
  expect(within(row("عباية كريب سادة")).getByText("٣٤ قطعة")).toBeVisible();

  const chips = screen.getByRole("group", { name: t.chipsLabel });
  expect(await within(chips).findByRole("button", { name: "الكل ١٢٤" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  expect(within(chips).getByRole("button", { name: "مخزون قليل ١٨" })).toBeVisible();
  expect(await screen.findByText(/^١٢٤ منتجاً في ٣ أقسام\./)).toBeVisible();
  expect(screen.getByRole("link", { name: t.new })).toHaveAttribute(
    "href",
    "/ar/catalog/products/new",
  );
});

it("asks the API for what the address says", async () => {
  address.query = "q=عبايه&stock=Low&bestSeller=yes&sort=PriceAsc&page=2";
  show();
  await screen.findByText("فستان سهرة ستان");
  const query = listCalls()[0]?.url.searchParams;
  expect(Object.fromEntries(query ?? [])).toEqual({
    q: "عبايه",
    stock: "Low",
    isBestSeller: "true",
    sort: "PriceAsc",
    page: "2",
    pageSize: "24",
  });
  expect(screen.getByRole("button", { name: "مخزون قليل ١٨" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
});

it("keeps the filters in the address: a chip, a category and the search", async () => {
  show();
  await screen.findByText("فستان سهرة ستان");
  await userEvent.click(await screen.findByRole("button", { name: "نفد ٧" }));
  expect(router.push).toHaveBeenLastCalledWith("/ar/catalog/products?stock=Out");

  await userEvent.selectOptions(
    screen.getByRole("combobox", { name: t.category }),
    "فساتين › سهرة",
  );
  expect(router.replace).toHaveBeenLastCalledWith("/ar/catalog/products?categoryId=4", {
    scroll: false,
  });

  await userEvent.type(screen.getByRole("searchbox", { name: t.search }), "فستان{Enter}");
  expect(router.replace).toHaveBeenLastCalledWith(
    `/ar/catalog/products?q=${encodeURIComponent("فستان")}`,
    { scroll: false },
  );
});

it("activates the selected products and lists the one that was skipped and why", async () => {
  bulkAnswer = {
    updated: [2],
    skipped: [{ id: 3, code: "PRODUCT_NOT_PUBLISHABLE", missing: ["image", "nameEn"] }],
  };
  show();
  await screen.findByText("فستان سهرة ستان");
  await userEvent.click(screen.getByRole("checkbox", { name: "تحديد عباية كريب سادة" }));
  await userEvent.click(screen.getByRole("checkbox", { name: "تحديد إسدال صلاة" }));

  const bar = screen.getByRole("region", { name: t.bulk.label });
  expect(within(bar).getByText("منتجان محددان")).toBeVisible();
  await userEvent.click(within(bar).getByRole("button", { name: t.bulk.activate }));

  expect(bulkBodies()).toEqual([{ ids: [2, 3], action: "Activate" }]);
  const result = (await screen.findByText("اتحدّث منتج واحد.")).closest<HTMLElement>(
    "[role=status]",
  );
  if (!result) throw new Error("The result is not shown");
  expect(within(result).getByText("منتج واحد لم يتغيّر:")).toBeVisible();
  expect(within(result).getByRole("listitem")).toHaveTextContent(
    "إسدال صلاة: ناقص: صورة واحدة على الأقل، الاسم بالإنجليزي",
  );
  // The selection is done with; the list is read again.
  expect(screen.queryByRole("region", { name: t.bulk.label })).toBeNull();
  await waitFor(() => expect(listCalls().length).toBeGreaterThan(1));
});

it("moves the selected products to a category the dialog asks for", async () => {
  bulkAnswer = { updated: [1], skipped: [] };
  show();
  await screen.findByText("فستان سهرة ستان");
  await userEvent.click(screen.getByRole("checkbox", { name: "تحديد فستان سهرة ستان" }));
  await userEvent.click(screen.getByRole("button", { name: t.bulk.move }));
  const dialog = await screen.findByRole("dialog", { name: t.move.title });
  await userEvent.click(within(dialog).getByRole("button", { name: t.move.confirm }));
  expect(await within(dialog).findAllByText(t.move.choose)).not.toHaveLength(0);
  expect(bulkBodies()).toEqual([]);

  await userEvent.selectOptions(
    within(dialog).getByRole("combobox", { name: t.move.to }),
    "عبايات",
  );
  await userEvent.click(within(dialog).getByRole("button", { name: t.move.confirm }));
  expect(bulkBodies()).toEqual([{ ids: [1], action: "Move", categoryId: 2 }]);
});

it("adds the selection to the best sellers and can select every match", async () => {
  bulkAnswer = { updated: [1, 2, 3], skipped: [] };
  show();
  await screen.findByText("فستان سهرة ستان");
  await userEvent.click(screen.getByRole("checkbox", { name: messages.dashboard.table.selectAll }));
  const bar = screen.getByRole("region", { name: t.bulk.label });
  expect(within(bar).getByText("٣ منتجات محددة")).toBeVisible();
  await userEvent.click(within(bar).getByRole("button", { name: "تحديد كل الـ ١٢٤" }));
  // Two pages of 100 bring every id; the fake API answers each with the same three.
  await waitFor(() =>
    expect(
      requests
        .filter(({ url }) => url.searchParams.get("pageSize") === "100")
        .map(({ url }) => url.searchParams.get("page")),
    ).toEqual(["1", "2"]),
  );
  await userEvent.click(within(bar).getByRole("button", { name: t.bulk.addBestSeller }));
  expect(bulkBodies()).toEqual([{ ids: [1, 2, 3], action: "BestSeller", isBestSeller: true }]);
});

it("makes a draft copy and opens it", async () => {
  show();
  await screen.findByText("فستان سهرة ستان");
  await userEvent.click(screen.getByRole("button", { name: `${t.duplicate} عباية كريب سادة` }));
  await waitFor(() => expect(router.push).toHaveBeenCalledWith("/ar/catalog/products/99/edit"));
  expect(
    requests.some(
      ({ method, url }) =>
        method === "POST" && url.pathname === "/api/v1/admin/products/2/duplicate",
    ),
  ).toBe(true);
  expect(await screen.findByText("اتعملت نسخة من عباية كريب سادة كمسودة.")).toBeVisible();
});

it("only shows the list to an admin who may not change the catalogue", async () => {
  show({ readOnly: true });
  await screen.findByText("فستان سهرة ستان");
  expect(screen.queryAllByRole("checkbox")).toHaveLength(0);
  expect(screen.queryByRole("link", { name: t.new })).toBeNull();
  expect(screen.queryByRole("button", { name: `${t.duplicate} عباية كريب سادة` })).toBeNull();
});
