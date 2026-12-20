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
import type { SizeGuideView } from "./size-guide-form";
import { SizeGuides } from "./SizeGuides";

const t = messages.dashboard.catalog.sizeGuides;
const tKinds = messages.dashboard.catalog.lookups;

vi.mock("next/navigation", () => ({
  usePathname: () => "/ar/catalog/lookups/size-guides",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));

const category = (id: number, nameAr: string, nameEn: string, children: unknown[] = []) => ({
  id,
  nameAr,
  nameEn,
  slug: nameEn.toLowerCase(),
  imageUrl: null,
  displayOrder: id,
  showOnHome: false,
  isActive: true,
  productCount: 0,
  children,
});

const abayas: SizeGuideView = {
  id: 5,
  categoryId: 1,
  productTypeId: null,
  titleAr: "دليل مقاسات العبايات",
  titleEn: "Abayas size guide",
  columns: [
    { headerAr: "المقاس", headerEn: "Size" },
    { headerAr: "الطول", headerEn: "Length" },
  ],
  rows: [
    ["S", "140"],
    ["M", "142"],
  ],
  notesAr: null,
  notesEn: null,
};

let guides: SizeGuideView[];
let requests: { method: string; path: string; body: unknown }[];
let answers: Record<string, () => Response>;

async function answer(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const body = request.method === "GET" ? undefined : await request.json().catch(() => undefined);
  const key = `${request.method} ${url.pathname}`;
  requests.push({ method: request.method, path: url.pathname, body });
  const special = answers[key];
  if (special) return special();
  if (key === "GET /api/v1/admin/size-guides") return Response.json(guides);
  if (key === "GET /api/v1/admin/categories")
    return Response.json([
      category(1, "عبايات", "Abayas"),
      category(2, "فساتين", "Dresses", [category(21, "سهرة", "Evening")]),
    ]);
  if (key === "GET /api/v1/admin/lookups/product-types")
    return Response.json([
      {
        id: 3,
        nameAr: "فستان",
        nameEn: "Dress",
        slug: "dress",
        isActive: true,
        displayOrder: 1,
        hex: null,
        minAge: null,
        maxAge: null,
        code: null,
        group: null,
        productCount: 0,
      },
    ]);
  if (url.pathname.startsWith("/api/v1/admin/lookups/")) return Response.json([]);
  if (request.method === "DELETE") return new Response(null, { status: 204 });
  return Response.json({ ...abayas, id: 9, ...(body as object) });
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
            {wrap(<SizeGuides />)}
          </ApiProvider>
        </ToastProvider>
      </LocaleProvider>
    </NextIntlClientProvider>,
  );
}

const sent = (method: string, path: string) =>
  requests.filter((call) => call.method === method && call.path === path).map(({ body }) => body);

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
  guides = [abayas];
  requests = [];
  answers = {};
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it("opens the first guide with its table and preview", async () => {
  show();
  expect(await screen.findByDisplayValue(abayas.titleAr)).toBeInTheDocument();
  expect(screen.getByRole("button", { name: /دليل مقاسات العبايات/ })).toHaveAttribute(
    "aria-current",
    "page",
  );
  expect(screen.getByText("قسم: عبايات", { selector: "span" })).toBeInTheDocument();
  const preview = screen.getByRole("table");
  expect(
    within(preview)
      .getAllByRole("columnheader")
      .map((cell) => cell.textContent),
  ).toEqual(["المقاس", "الطول"]);
  expect(within(preview).getAllByRole("row")).toHaveLength(3);
});

it("creates a guide for a category, with a column and a row added", async () => {
  const user = userEvent.setup();
  guides = [];
  show();

  // With no guide yet, a new one is open.
  const save = await screen.findByRole("button", { name: t.create });
  await user.click(save);
  expect(await screen.findByText(t.errors.targetRequired)).toBeInTheDocument();
  expect(sent("POST", "/api/v1/admin/size-guides")).toEqual([]);

  await user.type(screen.getByLabelText(t.titleAr), "دليل الفساتين");
  await user.type(screen.getByLabelText(t.titleEn), "Dresses guide");
  // The category that already has a guide is not offered; here none has one.
  await user.selectOptions(screen.getByLabelText(t.target), "category:21");
  await user.click(screen.getByRole("button", { name: t.addColumn }));
  await user.type(screen.getByLabelText("عنوان العمود ٥ بالعربي"), "الطول");
  await user.type(screen.getByLabelText("عنوان العمود ٥ بالإنجليزي"), "Length");
  await user.type(screen.getByLabelText("الصف ١، المقاس"), "S");
  await user.click(screen.getByRole("button", { name: t.addRow }));
  await user.type(screen.getByLabelText("الصف ٢، المقاس"), "M");
  await user.click(save);

  await waitFor(() =>
    expect(sent("POST", "/api/v1/admin/size-guides")).toEqual([
      {
        categoryId: 21,
        productTypeId: null,
        titleAr: "دليل الفساتين",
        titleEn: "Dresses guide",
        columns: [
          { headerAr: "المقاس", headerEn: "Size" },
          { headerAr: "الصدر", headerEn: "Bust" },
          { headerAr: "الخصر", headerEn: "Waist" },
          { headerAr: "الأرداف", headerEn: "Hips" },
          { headerAr: "الطول", headerEn: "Length" },
        ],
        rows: [
          ["S", "", "", "", ""],
          ["M", "", "", "", ""],
        ],
        notesAr: null,
        notesEn: null,
      },
    ]),
  );
  expect(await screen.findByText(t.created)).toBeInTheDocument();
});

it("does not offer a category that already has a guide, and explains a taken one", async () => {
  const user = userEvent.setup();
  answers["POST /api/v1/admin/size-guides"] = () => problem(409, "SIZE_GUIDE_TAKEN");
  show();
  await screen.findByDisplayValue(abayas.titleAr);

  await user.click(screen.getByRole("button", { name: tKinds.kinds["size-guides"].new }));
  const target = await screen.findByLabelText(t.target);
  expect(within(target).queryByRole("option", { name: "قسم: عبايات" })).not.toBeInTheDocument();

  await user.type(screen.getByLabelText(t.titleAr), "فستان");
  await user.type(screen.getByLabelText(t.titleEn), "Dress");
  await user.selectOptions(target, "type:3");
  await user.click(screen.getByRole("button", { name: t.create }));

  expect(await screen.findByText(t.errors.targetTaken)).toBeInTheDocument();
});

it("edits a guide: removes a column and saves the whole table", async () => {
  const user = userEvent.setup();
  show();
  await screen.findByDisplayValue(abayas.titleAr);
  expect(screen.queryByRole("button", { name: t.save })).not.toBeInTheDocument();

  await user.click(screen.getByRole("button", { name: "حذف عمود الطول" }));
  await user.click(await screen.findByRole("button", { name: t.save }));

  await waitFor(() =>
    expect(sent("PUT", "/api/v1/admin/size-guides/5")).toEqual([
      expect.objectContaining({
        categoryId: 1,
        columns: [{ headerAr: "المقاس", headerEn: "Size" }],
        rows: [["S"], ["M"]],
      }),
    ]),
  );
});

it("deletes a guide after asking", async () => {
  const user = userEvent.setup();
  show();
  await screen.findByDisplayValue(abayas.titleAr);

  await user.click(screen.getByRole("button", { name: t.delete }));
  await user.click(
    within(await screen.findByRole("dialog")).getByRole("button", { name: t.delete }),
  );

  await waitFor(() => expect(sent("DELETE", "/api/v1/admin/size-guides/5")).toHaveLength(1));
  expect(await screen.findByText(t.deleted)).toBeInTheDocument();
});

it("lets OrdersStaff read a guide without changing it", async () => {
  show({ readOnly: true });
  const title = await screen.findByDisplayValue(abayas.titleAr);
  expect(title).toHaveAttribute("readonly");
  expect(screen.queryByRole("button", { name: t.addRow })).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: t.delete })).not.toBeInTheDocument();
  expect(
    screen.queryByRole("button", { name: tKinds.kinds["size-guides"].new }),
  ).not.toBeInTheDocument();
});
