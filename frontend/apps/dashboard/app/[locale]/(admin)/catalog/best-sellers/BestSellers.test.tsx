import { ApiProvider } from "@dar-khadija/api-client";
import { LocaleProvider } from "@dar-khadija/ui";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import type { ReactNode } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import messages from "../../../../../../../packages/i18n/src/messages/ar.json";
import type { OrderedProduct } from "@/components/catalog/OrderedProductCard";
import { standInForLayout } from "@/components/editor/testing";
import { ToastProvider } from "@/components/ToastProvider";
import { ReadOnlyForTests } from "@/lib/write-access";
import { BestSellers } from "./BestSellers";

const t = messages.dashboard.catalog.bestSellers;
const tOrder = messages.dashboard.catalog.arrange.order;

vi.mock("next/navigation", () => ({
  usePathname: () => "/ar/catalog/best-sellers",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));

const product = (id: number, nameAr: string, categoryId: number) =>
  ({
    id,
    nameAr,
    nameEn: null,
    slug: `p-${id}`,
    status: "Active",
    price: 900,
    categoryId,
    isBestSeller: true,
    cover: null,
  }) satisfies OrderedProduct;

const category = (id: number, nameAr: string) => ({
  id,
  nameAr,
  nameEn: nameAr,
  slug: `c-${id}`,
  imageUrl: null,
  displayOrder: id,
  showOnHome: false,
  isActive: true,
  productCount: 1,
  children: [],
});

let bestSellers: OrderedProduct[];
let requests: { method: string; path: string; body: unknown }[];
let answers: Record<string, () => Response>;

async function answer(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const body = request.method === "GET" ? undefined : await request.json().catch(() => undefined);
  const key = `${request.method} ${url.pathname}`;
  requests.push({ method: request.method, path: url.pathname, body });
  const special = answers[key];
  if (special) return special();
  if (key === "GET /api/v1/admin/categories") {
    return Response.json([category(1, "فساتين"), category(2, "حقائب")]);
  }
  if (key === "GET /api/v1/admin/best-sellers/order") return Response.json(bestSellers);
  if (key === "PUT /api/v1/admin/best-sellers/order") {
    const ids = (body as { ids: number[] }).ids;
    return Response.json(ids.map((id) => bestSellers.find((each) => each.id === id)));
  }
  const flagged = /^PATCH \/api\/v1\/admin\/products\/(\d+)\/best-seller$/.exec(key);
  if (flagged) {
    const found = bestSellers.find((each) => each.id === Number(flagged[1]));
    return Response.json({ ...found, isBestSeller: false });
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
            {wrap(<BestSellers />)}
          </ApiProvider>
        </ToastProvider>
      </LocaleProvider>
    </NextIntlClientProvider>,
  );
}

const sent = (method: string, path: string) =>
  requests.filter((call) => call.method === method && call.path === path).map(({ body }) => body);
const grid = () => screen.findByRole("list", { name: t.gridLabel });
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
  bestSellers = [
    product(5, "فستان سهرة", 1),
    product(9, "حقيبة جلد", 2),
    product(7, "فستان كتان", 1),
  ];
  requests = [];
  answers = {};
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

it("shows best sellers from two categories, each with its category", async () => {
  show();
  const list = await grid();

  expect(names(list)).toEqual(["فستان سهرة", "حقيبة جلد", "فستان كتان"]);
  const cards = within(list).getAllByRole("listitem");
  await waitFor(() => expect(cards[1]).toHaveTextContent("حقائب"));
  expect(cards[0]).toHaveTextContent("فساتين");
  expect(screen.getByRole("link", { name: t.add })).toHaveAttribute(
    "href",
    "/ar/catalog/products?bestSeller=no",
  );
});

it("orders the dress and the bag together", async () => {
  const user = userEvent.setup();
  show();
  await grid();

  await user.click(screen.getByRole("button", { name: "نقل حقيبة جلد إلى الأول" }));
  await user.click(screen.getByRole("button", { name: tOrder.save }));

  await waitFor(() =>
    expect(sent("PUT", "/api/v1/admin/best-sellers/order")).toEqual([{ ids: [9, 5, 7] }]),
  );
  expect(await screen.findByText(tOrder.saved)).toBeInTheDocument();
});

it("takes the flag off a product and keeps the order she moved", async () => {
  const user = userEvent.setup();
  show();
  const list = await grid();

  await user.click(screen.getByRole("button", { name: "نقل فستان كتان إلى الأول" }));
  await user.click(screen.getByRole("button", { name: "إزالة حقيبة جلد من الأكثر مبيعاً" }));

  await waitFor(() =>
    expect(sent("PATCH", "/api/v1/admin/products/9/best-seller")).toEqual([
      { isBestSeller: false },
    ]),
  );
  await waitFor(() => expect(names(list)).toEqual(["فستان كتان", "فستان سهرة"]));
  expect(await screen.findByText("لم يعد حقيبة جلد من الأكثر مبيعاً")).toBeInTheDocument();
});

it("says what to do when there are none", async () => {
  bestSellers = [];
  show();

  expect(await screen.findByText(t.empty)).toBeInTheDocument();
});

it("lets OrdersStaff look without changing anything", async () => {
  show({ readOnly: true });
  await grid();

  expect(screen.queryByRole("link", { name: t.add })).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: /إزالة|إلى الأول/ })).toBeNull();
});
