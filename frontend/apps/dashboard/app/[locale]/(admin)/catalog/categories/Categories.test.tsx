import { ApiProvider } from "@dar-khadija/api-client";
import { LocaleProvider } from "@dar-khadija/ui";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import type { ReactNode } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import messages from "../../../../../../../packages/i18n/src/messages/ar.json";
import { standInForLayout } from "@/components/editor/testing";
import { ToastProvider } from "@/components/ToastProvider";
import { ReadOnlyForTests } from "@/lib/write-access";
import { Categories } from "./Categories";
import type { CategoryNode, CategoryView } from "./category-form";

const t = messages.dashboard.catalog.categories;

vi.mock("next/navigation", () => ({
  usePathname: () => "/ar/catalog/categories",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));

const node = (
  id: number,
  nameAr: string,
  nameEn: string,
  more: Partial<CategoryNode> = {},
): CategoryNode => ({
  id,
  nameAr,
  nameEn,
  slug: nameEn.toLowerCase().replace(/ /g, "-"),
  imageUrl: null,
  displayOrder: 1,
  showOnHome: false,
  isActive: true,
  productCount: 0,
  children: [],
  ...more,
});

const view = (category: CategoryNode, parentId: number | null = null): CategoryView => ({
  id: category.id,
  parentId,
  nameAr: category.nameAr,
  nameEn: category.nameEn,
  slug: category.slug,
  descriptionAr: null,
  descriptionEn: null,
  imageUrl: null,
  bannerImageUrl: null,
  displayOrder: category.displayOrder,
  showOnHome: category.showOnHome,
  homeProductsCount: 8,
  isActive: category.isActive,
  seoTitleAr: null,
  seoTitleEn: null,
  seoDescriptionAr: null,
  seoDescriptionEn: null,
});

const evening = node(21, "فساتين سهرة", "Evening dresses", { productCount: 9 });
const abayas = node(1, "عبايات", "Abayas", { productCount: 12, showOnHome: true });
const dresses = node(2, "فساتين", "Dresses", { productCount: 24, children: [evening] });
const empty = node(3, "حقائب", "Bags", { isActive: false });
let tree: CategoryNode[];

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
  const id = Number(url.pathname.split("/").at(-1));
  const found = tree.flatMap((top) => [top, ...top.children]).find((item) => item.id === id);
  const parent = tree.find((top) => top.children.some((child) => child.id === id));
  if (request.method === "GET" && found) return Response.json(view(found, parent?.id ?? null));
  return Response.json(found ? view(found) : {});
}

const problem = (status: number, code: string, more: object = {}) =>
  Response.json({ title: code, status, code, traceId: "t", ...more }, { status });

function show({ readOnly = false } = {}) {
  const wrap = (children: ReactNode) =>
    readOnly ? <ReadOnlyForTests>{children}</ReadOnlyForTests> : children;
  render(
    <NextIntlClientProvider locale="ar" messages={messages}>
      <LocaleProvider locale="ar">
        <ToastProvider>
          <ApiProvider baseUrl="https://api.test" fetch={answer}>
            {wrap(<Categories />)}
          </ApiProvider>
        </ToastProvider>
      </LocaleProvider>
    </NextIntlClientProvider>,
  );
}

const sent = (method: string, path: string) =>
  requests.filter((call) => call.method === method && call.path === path).map(({ body }) => body);

const ROW = 70;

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
  tree = [abayas, dresses, empty];
  requests = [];
  answers = {};
  // jsdom draws nothing, so every row gets a place: one below the other.
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (
    this: HTMLElement,
  ) {
    const row = this.closest("li");
    const index = row ? Array.from(row.parentElement?.children ?? []).indexOf(row) : 0;
    return new DOMRect(0, index * ROW, 600, ROW);
  });
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it("shows the tree with counts, home and inactive marks", async () => {
  show();
  const list = await screen.findByRole("list", { name: t.treeLabel });
  const rows = within(list).getAllByRole("listitem");

  expect(rows.map((row) => row.getAttribute("aria-level"))).toEqual(["1", "1", "2", "1"]);
  expect(rows[0]).toHaveTextContent("عبايات");
  expect(rows[0]).toHaveTextContent("١٢ منتجاً");
  expect(rows[0]).toHaveTextContent(t.onHome);
  expect(rows[3]).toHaveTextContent(t.inactive);
  expect(rows[3]).toHaveTextContent("لا منتجات");
  expect(screen.getByRole("button", { name: /الكل/ })).toHaveTextContent("٤");
});

it("adds a category with both names and the default home count", async () => {
  const user = userEvent.setup();
  show();
  await screen.findByRole("list", { name: t.treeLabel });

  await user.click(screen.getByRole("button", { name: t.new }));
  await user.click(await screen.findByRole("button", { name: t.form.create }));
  expect(await screen.findByText(t.form.nameArRequired)).toBeInTheDocument();
  expect(sent("POST", "/api/v1/admin/categories")).toEqual([]);

  await user.type(screen.getByLabelText(t.form.nameAr), "إسدالات");
  await user.type(screen.getByLabelText(t.form.nameEn), "Prayer dresses");
  await user.selectOptions(screen.getByLabelText(t.form.parent), String(dresses.id));
  await user.click(screen.getByRole("button", { name: t.form.create }));

  await waitFor(() =>
    expect(sent("POST", "/api/v1/admin/categories")).toEqual([
      expect.objectContaining({
        nameAr: "إسدالات",
        nameEn: "Prayer dresses",
        slug: null,
        parentId: dresses.id,
        showOnHome: false,
        homeProductsCount: 8,
        isActive: true,
      }),
    ]),
  );
  expect(await screen.findByText(t.form.created)).toBeInTheDocument();
});

it("shows a taken link next to the link field", async () => {
  const user = userEvent.setup();
  answers["POST /api/v1/admin/categories"] = () => problem(409, "SLUG_TAKEN");
  show();
  await screen.findByRole("list", { name: t.treeLabel });

  await user.click(screen.getByRole("button", { name: t.new }));
  await user.type(await screen.findByLabelText(t.form.nameAr), "فساتين");
  await user.type(screen.getByLabelText(t.form.nameEn), "Dresses");
  await user.type(screen.getByLabelText(t.form.slug), "dresses");
  await user.click(screen.getByRole("button", { name: t.form.create }));

  expect(await screen.findByText(t.form.slugTaken)).toBeInTheDocument();
});

it("edits a category it reads first", async () => {
  const user = userEvent.setup();
  show();
  await user.click(await screen.findByRole("button", { name: "تعديل عبايات" }));

  const nameEn = await screen.findByLabelText(t.form.nameEn);
  expect(nameEn).toHaveValue("Abayas");
  await user.clear(nameEn);
  await user.type(nameEn, "Abayas and sets");
  await user.click(screen.getByRole("button", { name: t.form.save }));

  await waitFor(() =>
    expect(sent("PUT", "/api/v1/admin/categories/1")).toEqual([
      expect.objectContaining({ nameEn: "Abayas and sets", showOnHome: true }),
    ]),
  );
});

it("explains why a category with products can't be deleted and offers to deactivate it", async () => {
  const user = userEvent.setup();
  show();
  await user.click(await screen.findByRole("button", { name: "تعديل عبايات" }));

  expect(await screen.findByText(/في القسم ١٢ منتجاً، فلا يمكن حذفه/)).toBeInTheDocument();
  expect(screen.getByRole("button", { name: t.form.delete })).toBeDisabled();

  await user.click(screen.getByRole("button", { name: t.form.deactivate }));

  await waitFor(() =>
    expect(sent("PUT", "/api/v1/admin/categories/1")).toEqual([
      expect.objectContaining({ isActive: false }),
    ]),
  );
});

it("keeps a parent from being deleted or put under another", async () => {
  const user = userEvent.setup();
  show();
  await user.click(await screen.findByRole("button", { name: "تعديل فساتين" }));

  expect(await screen.findByText(t.form.hasChildren)).toBeInTheDocument();
  expect(screen.getByLabelText(t.form.parent)).toBeDisabled();
  expect(screen.getByRole("button", { name: t.form.delete })).toBeDisabled();
});

it("deletes an empty category after asking", async () => {
  const user = userEvent.setup();
  show();
  await user.click(await screen.findByRole("button", { name: "تعديل حقائب" }));
  await user.click(await screen.findByRole("button", { name: t.form.delete }));

  const dialog = await screen.findByRole("dialog", { name: "حذف حقائب؟" });
  await user.click(within(dialog).getByRole("button", { name: t.form.delete }));

  await waitFor(() => expect(sent("DELETE", "/api/v1/admin/categories/3")).toHaveLength(1));
  expect(await screen.findByText(t.form.deleted)).toBeInTheDocument();
});

it("turns a category off from its row", async () => {
  const user = userEvent.setup();
  show();
  await user.click(await screen.findByRole("switch", { name: "عبايات ظاهر في المتجر" }));

  await waitFor(() =>
    expect(sent("PUT", "/api/v1/admin/categories/1")).toEqual([
      expect.objectContaining({ isActive: false, nameAr: "عبايات" }),
    ]),
  );
  expect(await screen.findByText("أُخفي عبايات من المتجر")).toBeInTheDocument();
});

/** dnd-kit listens for the next key only a moment after the last one. */
async function press(code: string) {
  fireEvent.keyDown(document.activeElement ?? document.body, { code });
  await act(() => new Promise((resolve) => setTimeout(resolve, 30)));
}

it("saves a new order only when asked, as the whole tree", async () => {
  const user = userEvent.setup();
  answers["PUT /api/v1/admin/categories/order"] = () => Response.json([dresses, abayas, empty]);
  show();
  await screen.findByRole("list", { name: t.treeLabel });

  screen.getByRole("button", { name: "تغيير مكان عبايات" }).focus();
  await press("Space");
  await press("ArrowDown");
  await press("ArrowDown");
  await press("Space");

  expect(await screen.findByText(t.order.changed)).toBeInTheDocument();
  expect(sent("PUT", "/api/v1/admin/categories/order")).toEqual([]);
  await user.click(screen.getByRole("button", { name: t.order.save }));

  await waitFor(() =>
    expect(sent("PUT", "/api/v1/admin/categories/order")).toEqual([
      [
        { id: 2, parentId: null, displayOrder: 1 },
        { id: 21, parentId: 2, displayOrder: 1 },
        { id: 1, parentId: null, displayOrder: 2 },
        { id: 3, parentId: null, displayOrder: 3 },
      ],
    ]),
  );
  await waitFor(() => expect(screen.queryByText(t.order.changed)).toBeNull());
});

it("tells her when the tree changed while she was ordering it", async () => {
  answers["PUT /api/v1/admin/categories/order"] = () => problem(409, "ORDER_OUT_OF_DATE");
  const user = userEvent.setup();
  show();
  await screen.findByRole("list", { name: t.treeLabel });

  screen.getByRole("button", { name: "تغيير مكان حقائب" }).focus();
  await press("Space");
  await press("ArrowUp");
  await press("ArrowLeft");
  await press("ArrowRight");
  await press("Space");
  await user.click(await screen.findByRole("button", { name: t.order.save }));

  expect(await screen.findByText(messages.dashboard.errors.ORDER_OUT_OF_DATE)).toBeInTheDocument();
});

it("orders only the whole tree: a search turns the handles off", async () => {
  const user = userEvent.setup();
  show();
  await screen.findByRole("list", { name: t.treeLabel });

  await user.type(screen.getByRole("searchbox", { name: t.search }), "سهرة");

  const rows = within(screen.getByRole("list", { name: t.treeLabel })).getAllByRole("listitem");
  expect(rows.map((row) => row.textContent)).toEqual([
    expect.stringContaining("فساتين"),
    expect.stringContaining("فساتين سهرة"),
  ]);
  expect(screen.queryByRole("button", { name: /^تغيير مكان/ })).toBeNull();
  expect(screen.getByText(t.filteredNote)).toBeInTheDocument();
});

it("changes nothing for admins who may only look", async () => {
  show({ readOnly: true });
  await screen.findByRole("list", { name: t.treeLabel });

  expect(screen.queryByRole("button", { name: t.new })).toBeNull();
  expect(screen.queryByRole("button", { name: /^تغيير مكان/ })).toBeNull();
  expect(screen.getByRole("switch", { name: "عبايات ظاهر في المتجر" })).toBeDisabled();
});
