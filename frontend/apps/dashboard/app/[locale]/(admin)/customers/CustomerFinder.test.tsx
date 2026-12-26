import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { Customers } from "./CustomersByRole";
import { fakeApi, MANAGER, ORDER_STAFF, problem, show, words } from "./testing";

const t = words.customers;
vi.mock("next/navigation", () => ({
  usePathname: () => "/ar/customers",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

const found = (count: number) =>
  Array.from({ length: count }, (_, at) => ({
    id: at + 1,
    name: `سارة ${at + 1}`,
    phone: "+201001234567",
    isBlocked: at === 1,
  }));
const field = () => screen.findByRole("searchbox", { name: words.pickers.customer.placeholder });
function open(count: number) {
  const api = fakeApi({ permissions: ORDER_STAFF, found: found(count) });
  show(<Customers />, api);
  return api;
}

it("gives order staff a search and no list", async () => {
  const { sent } = open(2);
  await field();
  // The top bar has a search too, so this one needs a name.
  expect(screen.getByRole("search", { name: t.title })).toBeInTheDocument();
  expect(screen.getByText(t.find.lead)).toBeInTheDocument();
  expect(screen.getByText(t.find.before)).toBeInTheDocument();
  expect(screen.queryByRole("table")).not.toBeInTheDocument();
  expect(sent).toEqual([]);
});

it("gives the others the list", async () => {
  const api = fakeApi({ permissions: MANAGER });
  show(<Customers />, api);
  expect(await screen.findByRole("link", { name: "سارة 1" })).toBeInTheDocument();
  expect(api.paths()).toEqual(["/customers/list"]);
});

it("finds a customer by what is typed, with her phone and her block", async () => {
  const { sent } = open(2);
  await userEvent.type(await field(), "  سارة  {Enter}");
  const link = await screen.findByRole("link", { name: "سارة 2" });
  expect(link).toHaveAttribute("href", "/ar/customers/2");
  const row = within(link.closest("tr") as HTMLElement);
  expect(row.getByText("+20 10 0123 4567")).toHaveAttribute("dir", "ltr");
  expect(row.getByText(t.blocked)).toBeInTheDocument();
  expect(sent).toEqual([
    { method: "POST", path: "/customers/search", search: "", body: { q: "سارة" } },
  ]);
  expect(screen.queryByText(t.find.more)).not.toBeInTheDocument();
});

it("says that there may be more than ten", async () => {
  open(10);
  await userEvent.type(await field(), "سارة{Enter}");
  expect(await screen.findByText(t.find.more)).toBeInTheDocument();
});

it("shows nobody again when the field is empty", async () => {
  open(2);
  await userEvent.type(await field(), "سارة{Enter}");
  await screen.findByRole("table");
  await userEvent.clear(await field());
  await waitFor(() => expect(screen.queryByRole("table")).not.toBeInTheDocument());
  expect(screen.getByText(t.find.before)).toBeInTheDocument();
});

it("says when there is nobody, and when it could not look", async () => {
  const api = open(0);
  await userEvent.type(await field(), "هدى{Enter}");
  expect(await screen.findByText(t.find.empty)).toBeInTheDocument();
  api.refuse("/customers/search", () => problem(400, "VALIDATION_FAILED"));
  await userEvent.type(await field(), " علي{Enter}");
  expect(await screen.findByRole("button", { name: words.common.retry })).toBeInTheDocument();
});
