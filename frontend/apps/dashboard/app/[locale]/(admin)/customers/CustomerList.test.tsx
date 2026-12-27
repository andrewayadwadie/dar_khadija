import { useQueryClient } from "@tanstack/react-query";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useEffect } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { downloadCsv } from "@/lib/download-csv";
import { CustomerList } from "./CustomerList";
import { aRow, fakeApi, MANAGER, OWNER, PHONE, problem, show, words } from "./testing";

const t = words.customers;
const { push, replace } = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn() }));
let address = "";
vi.mock("next/navigation", () => ({
  usePathname: () => "/ar/customers",
  useRouter: () => ({ push, replace }),
  useSearchParams: () => new URLSearchParams(address),
}));
vi.mock("@/lib/download-csv", () => ({ downloadCsv: vi.fn() }));

beforeEach(() => {
  address = "";
  vi.clearAllMocks();
  push.mockImplementation((path: string) => (address = path.split("?")[1] ?? ""));
});

/** Every key that the page asks with. */
let keys: () => string;
function Keys() {
  const client = useQueryClient();
  useEffect(() => {
    keys = () =>
      JSON.stringify(
        client
          .getQueryCache()
          .getAll()
          .map(({ queryKey }) => queryKey),
      );
  });
  return null;
}

function open(shop: Parameters<typeof fakeApi>[0] = {}) {
  const api = fakeApi(shop);
  show(
    <>
      <CustomerList />
      <Keys />
    </>,
    api,
  );
  return { ...api, lists: () => api.bodies("/customers/list") };
}
const search = () => screen.getByRole("searchbox", { name: t.search });
const row = async (name: string) => {
  const link = await screen.findByRole("link", { name });
  return within(link.closest("tr") as HTMLElement);
};

describe("the list", () => {
  it("shows who she is, what she ordered, and whether she is blocked", async () => {
    open({
      rows: [aRow(1), aRow(2, { isBlocked: true, orders: 0, totalSpent: 0, lastOrderAt: null })],
    });
    const first = await row("سارة 1");
    expect(first.getByRole("link")).toHaveAttribute("href", "/ar/customers/1");
    expect(first.getByText("+20 10 0000 0001")).toHaveAttribute("dir", "ltr");
    expect(first.getByText("١٬٨٥٠ ج.م")).toBeInTheDocument();
    expect(first.queryByText(t.blocked)).not.toBeInTheDocument();
    const second = await row("سارة 2");
    expect(second.getByText(t.blocked)).toBeInTheDocument();
    expect(second.getByText(words.common.none)).toBeInTheDocument();
    expect(screen.getByText(t.note)).toBeInTheDocument();
  });

  it("says what its figures count only under the rows", async () => {
    const api = fakeApi();
    let answer: (response: Response) => void = () => {};
    api.refuse("/customers/list", () => new Promise((resolve) => (answer = resolve)));
    show(<CustomerList />, api);
    await waitFor(() => expect(api.paths()).toContain("/customers/list"));
    expect(screen.queryByText(t.note)).not.toBeInTheDocument();
    answer(Response.json({ items: [aRow(1)], page: 1, pageSize: 24, total: 1 }));
    expect(await screen.findByText(t.note)).toBeInTheDocument();
  });

  it("asks for what she types in the body, and keeps it out of the address and the keys", async () => {
    address = "isBlocked=false&page=2";
    const { lists, sent } = open();
    await waitFor(() => expect(lists()).toHaveLength(1));
    await userEvent.type(search(), `${PHONE}{Enter}`);
    await waitFor(() => expect(lists().at(-1)).toMatchObject({ q: PHONE, isBlocked: false }));

    // A new search begins on its first page.
    expect(replace).toHaveBeenCalledWith("/ar/customers?isBlocked=false", { scroll: false });
    expect(sent.map((call) => call.search).join("")).toBe("");
    expect(keys()).not.toContain("1001234567");
    expect(JSON.stringify([push.mock.calls, replace.mock.calls])).not.toContain("1001234567");
  });

  it("sends the filters of the address, and puts new ones into it", async () => {
    address = "gender=Female&hasOrders=true&sort=MostSpent&page=2";
    const { lists } = open();
    await waitFor(() =>
      expect(lists()).toEqual([
        { gender: "Female", hasOrders: true, sort: "MostSpent", page: 2, pageSize: 24 },
      ]),
    );
    await userEvent.selectOptions(screen.getByLabelText(t.account), t.blocked);
    expect(push).toHaveBeenLastCalledWith(
      "/ar/customers?gender=Female&hasOrders=true&isBlocked=true&sort=MostSpent",
      { scroll: false },
    );
  });

  it("sorts in the ways the API knows", async () => {
    open();
    await userEvent.selectOptions(await screen.findByLabelText(t.sort), t.sorts.LastOrder);
    expect(push).toHaveBeenLastCalledWith("/ar/customers?sort=LastOrder", { scroll: false });
  });

  it("takes ages in Arabic digits once she is done, and says when they are the wrong way round", async () => {
    open();
    await userEvent.type(screen.getByLabelText(t.ageFrom), "٣٠");
    expect(push).not.toHaveBeenCalled();
    await userEvent.type(screen.getByLabelText(t.ageTo), "20");
    expect(push).toHaveBeenCalledTimes(1);
    expect(push).toHaveBeenLastCalledWith("/ar/customers?ageFrom=30", { scroll: false });
    await userEvent.tab();
    expect(screen.getByLabelText(t.ageTo)).toHaveAccessibleDescription(t.ageBackwards);
    expect(push).toHaveBeenCalledTimes(1);
  });

  it("clears the filters, and offers it only when there are some", async () => {
    open();
    await row("سارة 1");
    expect(screen.queryByRole("button", { name: t.clear })).not.toBeInTheDocument();
  });

  it("goes back to everyone, in the same order", async () => {
    address = "isBlocked=true&sort=Name";
    open();
    await userEvent.click(await screen.findByRole("button", { name: t.clear }));
    expect(push).toHaveBeenLastCalledWith("/ar/customers?sort=Name", { scroll: false });
  });

  it("tells an empty shop from a search without a result", async () => {
    open({ rows: [] });
    expect(await screen.findByText(t.emptyAll)).toBeInTheDocument();
    await userEvent.type(search(), "هدى{Enter}");
    expect(await screen.findByText(t.empty)).toBeInTheDocument();
  });

  it("can be tried again", async () => {
    const api = fakeApi();
    api.refuse("/customers/list", () => problem(400, "VALIDATION_FAILED"));
    show(<CustomerList />, api);
    const retry = await screen.findByRole("button", { name: words.common.retry });
    api.refuse("/customers/list");
    await userEvent.click(retry);
    expect(await screen.findByRole("link", { name: "سارة 1" })).toBeInTheDocument();
  });
});

describe("the file", () => {
  const button = () => screen.findByRole("button", { name: t.export.button });

  it("is only for the Owner", async () => {
    open({ permissions: MANAGER });
    await row("سارة 1");
    expect(screen.queryByRole("button", { name: t.export.button })).not.toBeInTheDocument();
  });

  it("says first what the customers did not agree to, and then has the customers of the list", async () => {
    address = "hasOrders=true&sort=Name&page=2";
    const { sent, bodies } = open({ permissions: OWNER });
    await userEvent.type(search(), "سارة{Enter}");
    await userEvent.click(await button());
    const dialog = within(screen.getByRole("dialog", { name: t.export.title }));
    expect(dialog.getByText(t.export.text)).toBeInTheDocument();
    expect(await dialog.findByText(/عميلتان، حسب البحث/)).toBeInTheDocument();
    expect(sent.some(({ path }) => path === "/customers/export")).toBe(false);

    await userEvent.click(dialog.getByRole("button", { name: t.export.download }));
    await waitFor(() => expect(downloadCsv).toHaveBeenCalledWith("الاسم\r\n", "customers"));
    expect(bodies("/customers/export")).toEqual([{ q: "سارة", hasOrders: true }]);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("asks her to narrow the list when it is too long", async () => {
    const api = fakeApi({ permissions: OWNER });
    api.refuse("/customers/export", () => problem(400, "EXPORT_TOO_LARGE"));
    show(<CustomerList />, api);
    await userEvent.click(await button());
    await userEvent.click(await screen.findByRole("button", { name: t.export.download }));
    expect(await screen.findByRole("alert")).toHaveTextContent(t.export.tooLarge);
    expect(downloadCsv).not.toHaveBeenCalled();
  });
});
