/* eslint-disable no-restricted-syntax -- the hex values are colours stored in the lookup list: data, not styling */
import { ApiProvider } from "@dar-khadija/api-client";
import { LocaleProvider } from "@dar-khadija/ui";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import type { ReactNode } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import messages from "../../../../../../../packages/i18n/src/messages/ar.json";
import { standInForLayout } from "@/components/editor/testing";
import { ToastProvider } from "@/components/ToastProvider";
import { ReadOnlyForTests } from "@/lib/write-access";
import type { Kind, LookupView } from "./lookup-form";
import { Lookups } from "./Lookups";

const t = messages.dashboard.catalog.lookups;

vi.mock("next/navigation", () => ({
  usePathname: () => "/ar/catalog/lookups/colors",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));

const item = (id: number, more: Partial<LookupView> = {}): LookupView => ({
  id,
  nameAr: null,
  nameEn: null,
  slug: null,
  isActive: true,
  displayOrder: id,
  hex: null,
  minAge: null,
  maxAge: null,
  code: null,
  group: null,
  productCount: 0,
  ...more,
});

const color = (id: number, nameAr: string, nameEn: string, hex: string, productCount = 0) =>
  item(id, { nameAr, nameEn, slug: nameEn.toLowerCase(), hex, productCount });

const olive = color(4, "زيتي", "Olive", "#5E6B4E", 14);
const mint = color(8, "نعناعي", "Mint", "#CCE4D2");
let lists: Record<string, LookupView[]>;
let requests: { method: string; path: string; body: unknown }[];
let answers: Record<string, () => Response>;

async function answer(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const body = request.method === "GET" ? undefined : await request.json().catch(() => undefined);
  const key = `${request.method} ${url.pathname}`;
  requests.push({ method: request.method, path: url.pathname, body });
  const special = answers[key];
  if (special) return special();
  if (key === "GET /api/v1/admin/size-guides") return Response.json([]);
  const kind = /\/lookups\/([a-z-]+)$/.exec(url.pathname)?.[1];
  if (request.method === "GET" && kind) return Response.json(lists[kind] ?? []);
  if (request.method === "DELETE") return new Response(null, { status: 204 });
  return Response.json({ ...item(99), ...(body as object) });
}

const problem = (status: number, code: string, more: object = {}) =>
  Response.json({ title: code, status, code, traceId: "t", ...more }, { status });

function show(kind: Kind = "colors", { readOnly = false } = {}) {
  const wrap = (children: ReactNode) =>
    readOnly ? <ReadOnlyForTests>{children}</ReadOnlyForTests> : children;
  render(
    <NextIntlClientProvider locale="ar" messages={messages}>
      <LocaleProvider locale="ar">
        <ToastProvider>
          <ApiProvider baseUrl="https://api.test" fetch={answer}>
            {wrap(<Lookups kind={kind} />)}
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
  lists = {
    colors: [color(1, "أسود", "Black", "#1F1F1F", 42), olive, mint],
    sizes: [
      item(11, { code: "S", group: "Clothing" }),
      item(12, { code: "M", group: "Clothing", productCount: 3 }),
      item(21, { code: "38", group: "Shoes" }),
    ],
  };
  requests = [];
  answers = {};
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it("lists the colours with swatch, hex and how many products use each", async () => {
  show();
  const list = await screen.findByRole("list", { name: t.kinds.colors.tab });
  const rows = within(list).getAllByRole("listitem");

  expect(rows).toHaveLength(3);
  expect(rows[0]).toHaveTextContent("أسود");
  expect(rows[0]).toHaveTextContent("#1F1F1F");
  expect(rows[0]).toHaveTextContent("في ٤٢ منتجاً");
  expect(rows[2]).toHaveTextContent("غير مستخدم");
  const tabs = screen.getByRole("navigation", { name: t.tabsLabel });
  expect(within(tabs).getByRole("link", { current: "page" })).toHaveTextContent(
    `${t.kinds.colors.tab}٣`,
  );
});

it("refuses deleting a colour in use and offers to deactivate it", async () => {
  const user = userEvent.setup();
  show();
  await screen.findByRole("list", { name: t.kinds.colors.tab });

  await user.click(screen.getByRole("button", { name: "حذف زيتي" }));

  const alert = await screen.findByRole("alert");
  expect(alert).toHaveTextContent("لا يمكن حذف «زيتي»");
  expect(alert).toHaveTextContent("يستخدمه ١٤ منتجاً");
  expect(sent("DELETE", "/api/v1/admin/lookups/colors/4")).toEqual([]);

  await user.click(within(alert).getByRole("button", { name: t.kinds.colors.deactivate }));
  await waitFor(() =>
    expect(sent("PUT", "/api/v1/admin/lookups/colors/4")).toEqual([
      expect.objectContaining({ nameAr: "زيتي", hex: "#5E6B4E", isActive: false, code: null }),
    ]),
  );
  await waitFor(() => expect(screen.queryByRole("alert")).not.toBeInTheDocument());
});

it("deletes an unused colour after asking", async () => {
  const user = userEvent.setup();
  show();
  await screen.findByRole("list", { name: t.kinds.colors.tab });

  await user.click(screen.getByRole("button", { name: "حذف نعناعي" }));
  const dialog = await screen.findByRole("dialog");
  await user.click(within(dialog).getByRole("button", { name: t.delete }));

  await waitFor(() => expect(sent("DELETE", "/api/v1/admin/lookups/colors/8")).toHaveLength(1));
  expect(await screen.findByText("حُذف نعناعي")).toBeInTheDocument();
});

it("explains a delete refused because a product took the colour meanwhile", async () => {
  const user = userEvent.setup();
  answers["DELETE /api/v1/admin/lookups/colors/8"] = () =>
    problem(409, "LOOKUP_IN_USE", { productCount: 2 });
  show();
  await screen.findByRole("list", { name: t.kinds.colors.tab });

  await user.click(screen.getByRole("button", { name: "حذف نعناعي" }));
  await user.click(
    within(await screen.findByRole("dialog")).getByRole("button", { name: t.delete }),
  );

  const alert = await screen.findByRole("alert");
  expect(alert).toHaveTextContent("لا يمكن حذف «نعناعي»");
  expect(alert).toHaveTextContent("يستخدمه منتجان");
});

it("adds a colour with both names and its swatch", async () => {
  const user = userEvent.setup();
  show();
  await screen.findByRole("list", { name: t.kinds.colors.tab });

  await user.click(screen.getByRole("button", { name: t.kinds.colors.new }));
  await user.click(await screen.findByRole("button", { name: t.form.create }));
  expect(await screen.findByText(t.form.nameArRequired)).toBeInTheDocument();

  await user.type(screen.getByLabelText(t.form.nameAr), "توتي");
  await user.click(screen.getByRole("tab", { name: /English/ }));
  await user.type(screen.getByLabelText(t.form.nameEn), "Mulberry");
  const hex = screen.getByLabelText(t.form.hex);
  await user.clear(hex);
  await user.type(hex, "#7b2d4f");
  await user.click(screen.getByRole("button", { name: t.form.create }));

  await waitFor(() =>
    expect(sent("POST", "/api/v1/admin/lookups/colors")).toEqual([
      {
        nameAr: "توتي",
        nameEn: "Mulberry",
        slug: null,
        isActive: true,
        hex: "#7B2D4F",
        minAge: null,
        maxAge: null,
        code: null,
        group: null,
      },
    ]),
  );
});

it("puts sizes in their groups and adds one with a code and a group only", async () => {
  const user = userEvent.setup();
  show("sizes");

  const clothing = await screen.findByRole("list", { name: t.groups.Clothing });
  expect(
    within(clothing)
      .getAllByRole("listitem")
      .map((row) => row.textContent),
  ).toEqual([expect.stringContaining("S"), expect.stringContaining("M")]);
  expect(
    within(screen.getByRole("list", { name: t.groups.Shoes })).getAllByRole("listitem"),
  ).toHaveLength(1);
  expect(screen.getAllByText(t.emptyGroup)).toHaveLength(2); // Bags and one size

  await user.click(screen.getByRole("button", { name: t.kinds.sizes.new }));
  await user.type(await screen.findByLabelText(t.form.code), "XL");
  await user.selectOptions(screen.getByLabelText(t.form.group), "Clothing");
  await user.click(screen.getByRole("button", { name: t.form.create }));

  await waitFor(() =>
    expect(sent("POST", "/api/v1/admin/lookups/sizes")).toEqual([
      expect.objectContaining({
        code: "XL",
        group: "Clothing",
        nameAr: null,
        slug: null,
        hex: null,
      }),
    ]),
  );
});

it("shows a taken size next to its field", async () => {
  const user = userEvent.setup();
  answers["POST /api/v1/admin/lookups/sizes"] = () => problem(409, "SIZE_TAKEN");
  show("sizes");
  await screen.findByRole("list", { name: t.groups.Clothing });

  await user.click(screen.getByRole("button", { name: t.kinds.sizes.new }));
  await user.type(await screen.findByLabelText(t.form.code), "M");
  await user.click(screen.getByRole("button", { name: t.form.create }));

  expect(await screen.findByText(t.form.codeTaken)).toBeInTheDocument();
});

it("lets OrdersStaff look without adding, dragging or deleting", async () => {
  show("colors", { readOnly: true });
  await screen.findByRole("list", { name: t.kinds.colors.tab });

  expect(screen.queryByRole("button", { name: t.kinds.colors.new })).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: /حذف/ })).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: /اسحبي|حرّكي|ترتيب/ })).not.toBeInTheDocument();
  for (const toggle of screen.getAllByRole("switch")) expect(toggle).toBeDisabled();
});
