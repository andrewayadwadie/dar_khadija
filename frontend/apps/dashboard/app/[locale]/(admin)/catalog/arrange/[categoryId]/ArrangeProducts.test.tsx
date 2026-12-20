import { ApiProvider } from "@dar-khadija/api-client";
import { LocaleProvider } from "@dar-khadija/ui";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import type { ReactNode } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import messages from "../../../../../../../../packages/i18n/src/messages/ar.json";
import type { OrderedProduct } from "@/components/catalog/OrderedProductCard";
import { standInForLayout } from "@/components/editor/testing";
import { ToastProvider } from "@/components/ToastProvider";
import { ReadOnlyForTests } from "@/lib/write-access";
import { ArrangeProducts, movedCount } from "./ArrangeProducts";

const t = messages.dashboard.catalog.arrange;
const push = vi.fn();

vi.mock("next/navigation", () => ({
  usePathname: () => "/ar/catalog/arrange/1",
  useRouter: () => ({ push, replace: vi.fn() }),
}));

const product = (id: number, nameAr: string, more: Partial<OrderedProduct> = {}) =>
  ({
    id,
    nameAr,
    nameEn: null,
    slug: `p-${id}`,
    status: "Active",
    price: 1250,
    categoryId: 1,
    isBestSeller: false,
    cover: null,
    ...more,
  }) satisfies OrderedProduct;

const products = [
  product(1, "عباية كريب"),
  product(2, "عباية كتان"),
  product(3, "عباية شيفون", { status: "Draft" }),
  product(4, "عباية ساتان"),
];
const abayas = {
  id: 1,
  parentId: null,
  nameAr: "عبايات",
  nameEn: "Abayas",
  slug: "abayas",
  descriptionAr: null,
  descriptionEn: null,
  imageUrl: null,
  bannerImageUrl: null,
  displayOrder: 1,
  showOnHome: true,
  homeProductsCount: 2,
  isActive: true,
  seoTitleAr: null,
  seoTitleEn: null,
  seoDescriptionAr: null,
  seoDescriptionEn: null,
};
const tree = [
  { ...abayas, productCount: 4, children: [] },
  { ...abayas, id: 2, nameAr: "فساتين", nameEn: "Dresses", productCount: 3, children: [] },
];

let requests: { method: string; path: string; body: unknown }[];
let answers: Record<string, () => Response>;

async function answer(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const body = request.method === "GET" ? undefined : await request.json().catch(() => undefined);
  const key = `${request.method} ${url.pathname}`;
  requests.push({ method: request.method, path: url.pathname, body });
  const special = answers[key];
  if (special) return special();
  if (key === "GET /api/v1/admin/categories") return Response.json(tree);
  if (key === "GET /api/v1/admin/categories/1") return Response.json(abayas);
  if (key === "GET /api/v1/admin/categories/1/products/order") return Response.json(products);
  if (key === "PUT /api/v1/admin/categories/1/products/order") {
    const ids = (body as { ids: number[] }).ids;
    return Response.json(ids.map((id) => products.find((each) => each.id === id)));
  }
  return Response.json({});
}

const problem = (status: number, code: string) =>
  Response.json({ title: code, status, code, traceId: "t" }, { status });

function show({ readOnly = false } = {}) {
  const wrap = (children: ReactNode) =>
    readOnly ? <ReadOnlyForTests>{children}</ReadOnlyForTests> : children;
  render(
    <NextIntlClientProvider locale="ar" messages={messages}>
      <LocaleProvider locale="ar">
        <ToastProvider>
          <ApiProvider baseUrl="https://api.test" fetch={answer}>
            {wrap(<ArrangeProducts categoryId={1} />)}
          </ApiProvider>
        </ToastProvider>
      </LocaleProvider>
    </NextIntlClientProvider>,
  );
}

const sent = (method: string, path: string) =>
  requests.filter((call) => call.method === method && call.path === path).map(({ body }) => body);

const grid = () => screen.findByRole("list", { name: "منتجات عبايات" });
const names = (list: HTMLElement) =>
  within(list)
    .getAllByRole("listitem")
    .map((card) => card.querySelector(".line-clamp-2")?.textContent);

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
  requests = [];
  answers = {};
  push.mockReset();
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (
    this: HTMLElement,
  ) {
    const card = this.closest("li");
    const index = card ? Array.from(card.parentElement?.children ?? []).indexOf(card) : 0;
    return new DOMRect(0, index * 100, 200, 100);
  });
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it("shows the category's products in order, with the home row and a draft mark", async () => {
  show();
  const list = await grid();

  expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("ترتيب منتجات: عبايات");
  expect(names(list)).toEqual(["عباية كريب", "عباية كتان", "عباية شيفون", "عباية ساتان"]);
  expect(screen.getByText("حد صف الصفحة الرئيسية: أول ٢")).toBeInTheDocument();
  expect(within(list).getByText("مسودة")).toBeInTheDocument();
  expect(screen.getByText(/٤ منتجات/)).toHaveTextContent(t.hiddenNote);
});

it("moves a product to the top and saves the whole order", async () => {
  const user = userEvent.setup();
  show();
  await grid();

  await user.click(screen.getByRole("button", { name: "نقل عباية ساتان إلى الأول" }));
  expect(screen.getByText("تغيّر ترتيب ٤ منتجات")).toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: t.order.save }));

  await waitFor(() =>
    expect(sent("PUT", "/api/v1/admin/categories/1/products/order")).toEqual([
      { ids: [4, 1, 2, 3] },
    ]),
  );
  expect(await screen.findByText(t.order.saved)).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: t.order.save })).not.toBeInTheDocument();
});

it("says the list changed meanwhile and keeps her order until she undoes it", async () => {
  const user = userEvent.setup();
  answers["PUT /api/v1/admin/categories/1/products/order"] = () =>
    problem(409, "ORDER_OUT_OF_DATE");
  show();
  const list = await grid();

  await user.click(screen.getByRole("button", { name: "نقل عباية كريب إلى الآخر" }));
  await user.click(screen.getByRole("button", { name: t.order.save }));

  expect(await screen.findByText(messages.dashboard.errors.ORDER_OUT_OF_DATE)).toBeInTheDocument();
  expect(names(list)[3]).toBe("عباية كريب");

  await user.click(screen.getByRole("button", { name: t.order.discard }));
  await waitFor(() => expect(names(list)[0]).toBe("عباية كريب"));
});

it("finds a product but orders only the whole list", async () => {
  const user = userEvent.setup();
  show();
  const list = await grid();

  await user.type(screen.getByRole("searchbox", { name: t.search }), "كتان");

  expect(names(list)).toEqual(["عباية كتان"]);
  expect(screen.queryByRole("button", { name: /إلى الأول/ })).not.toBeInTheDocument();
  expect(screen.getByText(t.filteredNote)).toBeInTheDocument();
});

it("opens another category from the switcher", async () => {
  const user = userEvent.setup();
  show();
  await grid();

  await user.selectOptions(await screen.findByLabelText(t.category), "2");

  expect(push).toHaveBeenCalledWith("/ar/catalog/arrange/2");
});

it("says so when the category is gone", async () => {
  answers["GET /api/v1/admin/categories/1/products/order"] = () =>
    problem(404, "CATEGORY_NOT_FOUND");
  answers["GET /api/v1/admin/categories/1"] = () => problem(404, "CATEGORY_NOT_FOUND");
  show();

  expect(await screen.findByText(t.missing)).toBeInTheDocument();
  expect(screen.getByRole("link", { name: t.back })).toHaveAttribute(
    "href",
    "/ar/catalog/categories",
  );
});

it("lets OrdersStaff look without moving anything", async () => {
  show({ readOnly: true });
  await grid();

  expect(screen.getByText(t.leadReadOnly)).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: /تغيير مكان|إلى الأول|إلى الآخر/ })).toBeNull();
});

it("counts the products that are not in their saved place", () => {
  const a = { id: 1 };
  const b = { id: 2 };
  const c = { id: 3 };
  expect(movedCount([a, b, c], [a, b, c])).toBe(0);
  expect(movedCount([a, b, c], [b, a, c])).toBe(2);
  expect(movedCount([a, b, c], [c, a, b])).toBe(3);
});
