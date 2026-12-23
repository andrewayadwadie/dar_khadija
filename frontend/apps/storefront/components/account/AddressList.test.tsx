import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, it, vi } from "vitest";
import type { Address } from "@/lib/auth/useAddresses";
import { accountPage, governorates, home, old, press } from "./accountPage";
import { AddressList } from "./AddressList";

let page: ReturnType<typeof accountPage>;
beforeEach(() => {
  page = accountPage();
  page.always("GET /api/v1/governorates", governorates);
  // jsdom has the element, but not its methods.
  HTMLDialogElement.prototype.showModal = vi.fn(function (this: HTMLDialogElement) {
    this.open = true;
  });
  HTMLDialogElement.prototype.close = vi.fn(function (this: HTMLDialogElement) {
    this.open = false;
  });
});

const open = (addresses: Address[], locale: "ar" | "en" = "en") => {
  page.always("GET /api/v1/me/addresses", addresses);
  page.open(<AddressList locale={locale} />, locale);
};
const card = async (name: string) => within(await screen.findByRole("listitem", { name }));
const titles = () => screen.getAllByRole("heading", { level: 2 }).map((title) => title.textContent);

it("shows every address in the order of the answer, with what she saved", async () => {
  open([home, old]);

  const first = await card("Home");
  expect(titles()).toEqual(["Home", "Smouha"]);
  expect(first.getByText("Default address")).toBeInTheDocument();
  expect(first.getByText(/Tayaran Street/).parentElement).toHaveTextContent(
    "Tayaran Street, Building 12, Floor 4, Apartment 9",
  );
  expect(first.getByText(/Nasr City/).parentElement).toHaveTextContent(
    "Seventh District, Nasr City, Cairo",
  );
  expect(first.getByText("Next to the pharmacy")).toBeInTheDocument();
  expect(first.getByText("+20 11 9876 5432")).toHaveAttribute("dir", "ltr");
  expect(first.queryByText(/don’t deliver/)).toBeNull();
  expect(first.queryByRole("button", { name: /^Make default/ })).toBeNull();
});

it("marks an address the shop does not deliver to for now", async () => {
  open([home, old]);

  const second = await card("Smouha");
  expect(second.getByText(/We don’t deliver to Alexandria for now/)).toBeInTheDocument();
  expect(second.queryByText("Default address")).toBeNull();
  expect(second.getByText(/Fawzy Moaz/).parentElement).toHaveTextContent("Fawzy Moaz, Building 3");
});

it("invites her to save her first address", async () => {
  open([]);
  expect(await screen.findByText("No saved addresses")).toBeInTheDocument();

  await press("Add address");
  expect(screen.getByRole("heading", { name: "New address" })).toHaveFocus();
  expect(screen.queryByText("No saved addresses")).toBeNull();

  await press("Cancel");
  expect(screen.getByRole("button", { name: "Add address" })).toHaveFocus();
});

it("shows a saved address in the list and takes her to it", async () => {
  open([home]);
  await card("Home");
  await press("Add address");
  await userEvent.selectOptions(screen.getByRole("combobox", { name: "Governorate" }), "Giza");
  await userEvent.type(screen.getByRole("textbox", { name: "City" }), "Dokki");
  await userEvent.type(screen.getByRole("textbox", { name: "Street" }), "Tahrir");
  await userEvent.type(screen.getByRole("textbox", { name: "Building or villa number" }), "7");
  const added = { ...old, id: 13, city: "Dokki", deliverable: true };
  page.reply([home, added]);
  await press("Save address");

  expect(await screen.findByText("The address is saved")).toBeInTheDocument();
  expect((await page.sent()).call).toBe("POST /api/v1/me/addresses");
  expect(titles()).toEqual(["Home", "Dokki"]);
  expect(screen.getByRole("heading", { name: "Dokki" })).toHaveFocus();
});

it("opens an address to change it, and comes back to it", async () => {
  open([home, old]);
  await card("Home");
  await press("Edit Home");
  expect(screen.getByRole("heading", { name: "Edit address" })).toHaveFocus();
  expect(screen.getByRole("textbox", { name: "Street" })).toHaveValue("Tayaran Street");

  await press("Cancel");
  expect(screen.getByRole("button", { name: "Edit Home" })).toHaveFocus();
});

it("makes another address the default", async () => {
  open([home, old]);
  await card("Smouha");
  page.reply([
    { ...old, isDefault: true },
    { ...home, isDefault: false },
  ]);
  await press("Make default: Smouha");

  expect(await screen.findByText("Your default address is changed")).toBeInTheDocument();
  expect((await page.sent()).call).toBe("POST /api/v1/me/addresses/12/default");
  expect(titles()).toEqual(["Smouha", "Home"]);
  // Its button is gone, so the focus stays with the address.
  expect(screen.getByRole("heading", { name: "Smouha" })).toHaveFocus();
});

it("deletes an address only after she confirms", async () => {
  open([home, old]);
  await card("Home");
  await press("Delete Home");
  const dialog = within(screen.getByRole("dialog", { name: "Delete address" }));
  expect(dialog.getByText(/Home/)).toBeInTheDocument();
  await userEvent.click(dialog.getByRole("button", { name: "Cancel" }));
  expect(page.network.mock.calls.map(([request]) => request.method)).toEqual(["GET", "GET"]);

  await press("Delete Home");
  page.reply([{ ...old, isDefault: true }]);
  await press("Delete address");
  expect(await screen.findByText("The address is deleted")).toBeInTheDocument();
  expect((await page.sent()).call).toBe("DELETE /api/v1/me/addresses/11");
  expect(titles()).toEqual(["Smouha"]);
  expect(screen.getByRole("heading", { name: "Smouha" })).toHaveFocus();
});

it("offers to add one again after the last is deleted", async () => {
  open([home]);
  await card("Home");
  await press("Delete Home");
  page.reply([]);
  await press("Delete address");
  expect(await screen.findByText("No saved addresses")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Add address" })).toHaveFocus();
});

it("keeps the question open when deleting fails", async () => {
  open([home]);
  await card("Home");
  await press("Delete Home");
  page.refuse(500, { code: "INTERNAL_ERROR" });
  await press("Delete address");
  const dialog = within(screen.getByRole("dialog", { name: "Delete address" }));
  expect(await dialog.findByRole("alert")).toHaveTextContent("We couldn’t complete your request");
  expect(titles()).toContain("Home");
});

it("takes an address out that she deleted on another device", async () => {
  open([home, old]);
  await card("Smouha");
  page.always("GET /api/v1/me/addresses", [home]);
  page.refuse(404, { code: "ADDRESS_NOT_FOUND" });
  await press("Make default: Smouha");
  await waitFor(() => expect(titles()).toEqual(["Home"]));
  expect(screen.getByRole("alert")).toHaveTextContent("This address no longer exists");
});

it("says that ten are the most instead of offering another", async () => {
  open(Array.from({ length: 10 }, (_, index) => ({ ...old, id: index + 1 })));
  expect(await screen.findByText(/You have 10 addresses, which is the most/)).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Add address" })).toBeNull();
});

it("offers no new address while the shop delivers nowhere", async () => {
  page.always("GET /api/v1/governorates", []);
  open([]);
  expect(await screen.findByText(/We don’t deliver anywhere for now/)).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Add address" })).toBeNull();
});

it("lets her try again when her addresses cannot be read", async () => {
  page.refuse(403, { code: "FORBIDDEN" });
  page.refuse(403, { code: "FORBIDDEN" });
  open([home]);
  expect(await screen.findByRole("alert")).toHaveTextContent("We couldn’t load your addresses");
  await press("Try again");
  expect(await screen.findByRole("heading", { name: "Home" })).toBeInTheDocument();
});

it("speaks Arabic", async () => {
  open([home, old], "ar");
  expect(await screen.findByText("العنوان الأساسي")).toBeInTheDocument();
  expect(screen.getByText(/Tayaran Street/).parentElement).toHaveTextContent(
    "Tayaran Street، عمارة 12، الدور 4، شقة 9",
  );
  expect(screen.getByRole("button", { name: "أضيفي عنواناً" })).toBeInTheDocument();
});
