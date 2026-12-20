import { ApiProvider } from "@dar-khadija/api-client";
import { LocaleProvider } from "@dar-khadija/ui";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import type { ReactNode } from "react";
import { beforeEach, expect, it, vi } from "vitest";
import messages from "../../../../../../../../packages/i18n/src/messages/ar.json";
import { standInForLayout } from "@/components/editor/testing";
import { ToastProvider } from "@/components/ToastProvider";
import { ReadOnlyForTests } from "@/lib/write-access";
import type { ProductView } from "./product-form";
import { ProductEditor } from "./ProductEditor";

const t = messages.dashboard.catalog.editor;
const tList = messages.dashboard.catalog.products;
const tStore = messages.dashboard.store;
const router = { push: vi.fn(), replace: vi.fn() };

vi.mock("next/navigation", () => ({
  usePathname: () => "/ar/catalog/products/7/edit",
  useRouter: () => router,
}));

const lookup = (id: number, nameAr: string, extra: object = {}) => ({
  id,
  nameAr,
  nameEn: nameAr,
  slug: `l${id}`,
  isActive: true,
  displayOrder: id,
  hex: null,
  minAge: null,
  maxAge: null,
  code: null,
  group: null,
  ...extra,
});
const lookups: Record<string, unknown[]> = {
  "product-types": [lookup(1, "فستان")],
  "age-groups": [lookup(2, "نساء")],
  colors: [lookup(3, "أسود"), lookup(4, "وردي")],
  sizes: [lookup(5, "S", { code: "S", group: "Clothing" })],
  tags: [lookup(6, "سهرة"), lookup(7, "ستان")],
  materials: [lookup(8, "ستان")],
  occasions: [lookup(9, "فرح")],
  seasons: [lookup(10, "كل المواسم")],
  fits: [lookup(11, "واسع")],
};

const product = (more: Partial<ProductView> = {}): ProductView => ({
  id: 7,
  status: "Draft",
  nameAr: "فستان سهرة ستان",
  nameEn: null,
  slug: "satin-evening-dress",
  shortDescriptionAr: null,
  shortDescriptionEn: null,
  descriptionHtmlAr: "<p>فستان طويل من الستان.</p>",
  descriptionHtmlEn: null,
  categoryId: 2,
  productTypeId: 1,
  ageGroupId: 2,
  materialId: null,
  fitId: null,
  seasonId: null,
  price: 1890,
  compareAtPrice: null,
  costPrice: 1100,
  publishedAt: null,
  newUntil: null,
  isBestSeller: false,
  displayOrder: 1,
  careAr: null,
  careEn: null,
  modelInfoAr: null,
  modelInfoEn: null,
  videoUrl: null,
  weightGrams: null,
  searchKeywordsAr: null,
  searchKeywordsEn: null,
  seoTitleAr: null,
  seoTitleEn: null,
  seoDescriptionAr: null,
  seoDescriptionEn: null,
  tagIds: [],
  occasionIds: [],
  variants: [{ id: 1, colorId: null, sizeId: null, sku: null, stockQuantity: 5, isActive: true }],
  images: [
    {
      id: 1,
      url: "https://cdn.test/p/1-1600.webp",
      width: 1600,
      height: 2000,
      widths: [320, 1600],
      lqip: "data:image/webp;base64,AA",
      altAr: null,
      altEn: null,
      colorId: null,
      displayOrder: 1,
    },
  ],
  missingForPublish: ["nameEn", "descriptionEn"],
  rowVersion: "00000000000007D1",
  ...more,
});

type Call = { method: string; path: string; body: unknown };
let requests: Call[];
let stored: ProductView;
/** Answers for one path and method, in place of the normal one. */
let overrides: Map<string, (body: unknown) => Response>;

async function answer(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const body = request.method === "GET" ? undefined : await request.json().catch(() => undefined);
  const path = url.pathname;
  requests.push({ method: request.method, path, body });
  const override = overrides.get(`${request.method} ${path}`);
  if (override) return override(body);

  const kind = /\/lookups\/([a-z-]+)$/.exec(path)?.[1];
  if (kind) return Response.json(lookups[kind] ?? []);
  if (path === "/api/v1/admin/categories") {
    return Response.json([
      {
        id: 1,
        nameAr: "فساتين",
        nameEn: "Dresses",
        slug: "dresses",
        imageUrl: null,
        displayOrder: 1,
        showOnHome: false,
        isActive: true,
        children: [
          {
            id: 2,
            nameAr: "فساتين سهرة",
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
    ]);
  }
  if (path === "/api/v1/settings/public") return Response.json({ lowStockThreshold: 3 });
  const next = (changes: Partial<ProductView>) => {
    const version = (parseInt(stored.rowVersion, 16) + 1).toString(16).toUpperCase();
    stored = { ...stored, ...changes, rowVersion: version.padStart(16, "0") };
    return Response.json(stored);
  };
  const fields = body as Partial<ProductView> & { descriptionHtmlEn?: string };
  if (request.method === "GET" && path === "/api/v1/admin/products/7") return Response.json(stored);
  if (request.method === "POST" && path === "/api/v1/admin/products") {
    // A new draft has one variant without colour or size, and nothing in stock.
    stored = product({
      ...fields,
      id: 12,
      images: [],
      variants: [
        { id: 1, colorId: null, sizeId: null, sku: null, stockQuantity: 0, isActive: true },
      ],
      rowVersion: "0000000000000001",
    });
    return Response.json(stored, { status: 201 });
  }
  if (request.method === "PUT" && path === "/api/v1/admin/products/7") return next(fields);
  if (request.method === "PUT" && path.endsWith("/variants")) {
    const rows = (body as { rows: ProductView["variants"] }).rows;
    return next({ variants: rows.map((row, at) => ({ ...row, id: at + 1 })) });
  }
  if (request.method === "PATCH" && path.endsWith("/best-seller")) {
    // The flag changes the row version too, but answers with the card, not the product.
    next({ isBestSeller: (body as { isBestSeller: boolean }).isBestSeller });
    return Response.json({ id: stored.id, isBestSeller: stored.isBestSeller });
  }
  if (request.method === "POST" && path.endsWith("/publish")) {
    return next({ status: "Active", publishedAt: "2026-12-19T10:00:00Z" });
  }
  return Response.json(
    { title: "x", status: 404, code: "NOT_FOUND", traceId: "t" },
    { status: 404 },
  );
}

beforeEach(() => {
  requests = [];
  stored = product();
  overrides = new Map();
  router.push.mockReset();
  router.replace.mockReset();
  standInForLayout();
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      observe() {}
      disconnect() {}
      unobserve() {}
    },
  );
});

function show({ productId = 7 as number | null, readOnly = false } = {}) {
  const wrap = (children: ReactNode) =>
    readOnly ? <ReadOnlyForTests>{children}</ReadOnlyForTests> : children;
  render(
    <NextIntlClientProvider locale="ar" messages={messages}>
      <LocaleProvider locale="ar">
        <ToastProvider>
          <ApiProvider baseUrl="https://api.test" fetch={answer}>
            {wrap(<ProductEditor productId={productId} />)}
          </ApiProvider>
        </ToastProvider>
      </LocaleProvider>
    </NextIntlClientProvider>,
  );
}

const loaded = () => screen.findByRole("heading", { level: 1, name: "فستان سهرة ستان" });
const sent = (method: string, end: string) =>
  requests.filter((call) => call.method === method && call.path.endsWith(end));
const englishTab = () =>
  within(screen.getByRole("tablist", { name: t.languages })).getByRole("tab", { name: /English/ });

it("shows the product in two columns, with what publishing still needs", async () => {
  show();
  await loaded();

  expect(screen.getByLabelText(t.name)).toHaveValue("فستان سهرة ستان");
  expect(screen.getByLabelText(t.name)).toHaveAttribute("dir", "rtl");
  expect(englishTab()).toHaveAccessibleName(/ينقصها حقلان/);
  expect(screen.getByLabelText(t.category)).toHaveValue("2");
  expect(screen.getByLabelText(t.cost)).toHaveValue("1100");
  expect(screen.getByText(t.notPublished)).toBeVisible();
  expect(screen.getByText("٤ من ٥")).toBeVisible();
  expect(screen.getByText(`· النشر يحتاج: ${t.checklist.en}`)).toBeVisible();
  expect(screen.getByRole("button", { name: t.saveDraft })).toBeDisabled();
});

it("lists what is missing instead of publishing, and opens the English tab", async () => {
  show();
  await loaded();

  await userEvent.click(screen.getByRole("button", { name: t.publish }));

  const refusal = screen.getByText(t.refusedTitle).closest("[role=alert]") as HTMLElement;
  expect(within(refusal).getByText(tList.missing.nameEn)).toBeVisible();
  expect(within(refusal).getByText(tList.missing.descriptionEn)).toBeVisible();
  expect(englishTab()).toHaveAttribute("aria-selected", "true");
  expect(screen.getByLabelText(t.name)).toHaveFocus();
  expect(screen.getByLabelText(t.name)).toHaveAttribute("dir", "ltr");
  expect(screen.getByLabelText(t.name)).toHaveAccessibleDescription(t.neededToPublish);
  expect(sent("POST", "/publish")).toHaveLength(0);
});

it("saves only the fields when only the fields changed, with the row version", async () => {
  show();
  await loaded();

  await userEvent.clear(screen.getByLabelText(t.price));
  await userEvent.type(screen.getByLabelText(t.price), "1950");
  await userEvent.click(screen.getByRole("button", { name: t.saveDraft }));

  await screen.findByText(t.draftSaved);
  const [put] = sent("PUT", "/products/7");
  expect(put?.body).toMatchObject({ price: 1950, rowVersion: "00000000000007D1", nameEn: null });
  expect(sent("PUT", "/variants")).toHaveLength(0);
  expect(screen.getByRole("button", { name: t.saveDraft })).toBeDisabled();
});

it("saves the matrix after the fields, under the version the first save returned", async () => {
  show();
  await loaded();

  await userEvent.type(screen.getByLabelText(t.weight), "650");
  await userEvent.click(screen.getByRole("button", { name: "أسود" }));
  await userEvent.click(screen.getByRole("button", { name: t.saveDraft }));

  await screen.findByText(t.draftSaved);
  expect(sent("PUT", "/products/7")[0]?.body).toMatchObject({ weightGrams: 650 });
  expect(sent("PUT", "/variants")[0]?.body).toEqual({
    rowVersion: "00000000000007D2",
    colorIds: [3],
    sizeIds: [],
    rows: [{ colorId: 3, sizeId: null, sku: null, stockQuantity: 0, isActive: true }],
  });
});

it("flags a best seller on its own call, and saves next under the version it made", async () => {
  show();
  await loaded();

  await userEvent.click(screen.getByLabelText(t.bestSeller));
  await userEvent.click(screen.getByRole("button", { name: t.saveDraft }));

  await screen.findByText(t.draftSaved);
  expect(sent("PATCH", "/products/7/best-seller").map(({ body }) => body)).toEqual([
    { isBestSeller: true },
  ]);
  expect(sent("PUT", "/products/7")).toHaveLength(0);
  expect(screen.getByLabelText(t.bestSeller)).toBeChecked();

  await userEvent.type(screen.getByLabelText(t.weight), "650");
  await userEvent.click(screen.getByRole("button", { name: t.saveDraft }));

  await waitFor(() =>
    expect(sent("PUT", "/products/7")[0]?.body).toMatchObject({ rowVersion: "00000000000007D2" }),
  );
});

it("checks the prices before sending", async () => {
  show();
  await loaded();

  await userEvent.type(screen.getByLabelText(t.compareAt), "1500");
  await userEvent.click(screen.getByRole("button", { name: t.saveDraft }));

  expect(await screen.findByText(t.compareAtError)).toBeVisible();
  expect(screen.getByLabelText(t.compareAt)).toHaveFocus();
  expect(sent("PUT", "/products/7")).toHaveLength(0);
});

it("saves and publishes a complete product", async () => {
  stored = product({
    nameEn: "Satin evening dress",
    descriptionHtmlEn: "<p>A long satin dress.</p>",
    missingForPublish: [],
  });
  show();
  await loaded();

  await userEvent.click(screen.getByRole("button", { name: t.publish }));

  await screen.findByText(t.published);
  expect(sent("PUT", "/products/7")).toHaveLength(0);
  expect(sent("POST", "/publish")).toHaveLength(1);
  // Live now: one button saves the changes, and the store can be opened.
  expect(screen.getByRole("button", { name: t.save })).toBeDisabled();
  expect(screen.queryByRole("button", { name: t.publish })).not.toBeInTheDocument();
  expect(screen.getByRole("link", { name: new RegExp(t.preview) })).toHaveAttribute(
    "href",
    "http://localhost:3000/ar/p/satin-evening-dress",
  );
});

it("shows what the server says publishing needs", async () => {
  stored = product({
    nameEn: "Satin evening dress",
    descriptionHtmlEn: "<p>A long satin dress.</p>",
  });
  overrides.set("POST /api/v1/admin/products/7/publish", () =>
    Response.json(
      {
        title: "x",
        status: 422,
        code: "PRODUCT_NOT_PUBLISHABLE",
        traceId: "t",
        missing: ["image"],
      },
      { status: 422 },
    ),
  );
  show();
  await loaded();

  await userEvent.click(screen.getByRole("button", { name: t.publish }));

  const refusal = (await screen.findByText(t.refusedTitle)).closest("[role=alert]") as HTMLElement;
  expect(within(refusal).getByText(tList.missing.image)).toBeVisible();
});

it("keeps what she typed when someone else saved, and saves it on the newest copy", async () => {
  show();
  await loaded();
  let refusals = 1;
  overrides.set("PUT /api/v1/admin/products/7", (body) => {
    if (refusals-- > 0) {
      stored = { ...stored, price: 2000, rowVersion: "00000000000007D9" };
      return Response.json(
        { title: "x", status: 409, code: "CONCURRENCY_CONFLICT", traceId: "t" },
        { status: 409 },
      );
    }
    stored = { ...stored, ...(body as object), rowVersion: "00000000000007DA" };
    return Response.json(stored);
  });

  await userEvent.type(screen.getByLabelText(t.weight), "650");
  await userEvent.click(screen.getByRole("button", { name: t.saveDraft }));

  const conflict = (await screen.findByText(tStore.conflict.title)).closest(
    "[role=alert]",
  ) as HTMLElement;
  expect(within(conflict).getByText(t.price)).toBeVisible();
  expect(within(conflict).getByText(t.weight)).toBeVisible();
  await userEvent.click(within(conflict).getByRole("button", { name: tStore.conflict.applyMine }));

  expect(screen.getByLabelText(t.price)).toHaveValue("2000");
  expect(screen.getByLabelText(t.weight)).toHaveValue("650");
  await userEvent.click(screen.getByRole("button", { name: t.saveDraft }));

  await screen.findByText(t.draftSaved);
  expect(sent("PUT", "/products/7").at(-1)?.body).toMatchObject({
    price: 2000,
    weightGrams: 650,
    rowVersion: "00000000000007D9",
  });
});

it("makes a new product as a draft and opens its page", async () => {
  show({ productId: null });
  await screen.findByRole("heading", { level: 1, name: t.newTitle });
  expect(screen.getByText(messages.dashboard.catalog.images.saveFirst)).toBeVisible();

  await userEvent.type(screen.getByLabelText(t.name), "عباية كريب");
  await userEvent.selectOptions(screen.getByLabelText(t.category), "2");
  await userEvent.selectOptions(screen.getByLabelText(t.type), "1");
  await userEvent.selectOptions(screen.getByLabelText(t.ageGroup), "2");
  fireEvent.change(screen.getByLabelText(t.price), { target: { value: "1250" } });
  await userEvent.click(screen.getByRole("button", { name: t.saveDraft }));

  await screen.findByText(t.created);
  expect(sent("POST", "/products")[0]?.body).toMatchObject({
    nameAr: "عباية كريب",
    categoryId: 2,
    productTypeId: 1,
    ageGroupId: 2,
    price: 1250,
    rowVersion: null,
  });
  expect(sent("PUT", "/variants")).toHaveLength(0);
  expect(router.replace).toHaveBeenCalledWith("/ar/catalog/products/12/edit");
});

it("only shows the product to an admin who may not change the catalogue", async () => {
  stored = product({ costPrice: null });
  show({ readOnly: true });
  await loaded();

  expect(screen.getByLabelText(t.name)).toHaveAttribute("readonly");
  expect(screen.queryByLabelText(t.cost)).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: t.saveDraft })).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: t.publish })).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: t.archive })).not.toBeInTheDocument();
  expect(screen.getByLabelText(t.category)).toBeDisabled();
});

it("says so when the product does not exist", async () => {
  overrides.set("GET /api/v1/admin/products/7", () =>
    Response.json(
      { title: "x", status: 404, code: "PRODUCT_NOT_FOUND", traceId: "t" },
      { status: 404 },
    ),
  );
  show();

  expect(await screen.findByRole("heading", { level: 1, name: t.notFound })).toBeVisible();
});
