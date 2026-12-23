import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, it, vi } from "vitest";
import type { Address } from "@/lib/auth/useAddresses";
import { accountPage, governorates, home, old, press } from "./accountPage";
import { AddressForm } from "./AddressForm";

let page: ReturnType<typeof accountPage>;
const onSaved = vi.fn();
const onOutdated = vi.fn();
beforeEach(() => {
  page = accountPage();
  onSaved.mockReset();
  onOutdated.mockReset();
});

const open = (address?: Address) =>
  page.open(
    <AddressForm
      locale="en"
      address={address}
      governorates={governorates}
      onSaved={onSaved}
      onCancel={() => undefined}
      onOutdated={onOutdated}
    />,
  );
const field = (name: string) => screen.getByRole("textbox", { name });
const governorate = () => screen.getByRole("combobox", { name: "Governorate" });
async function fillIn() {
  await userEvent.selectOptions(governorate(), "Giza");
  await userEvent.type(field("City"), "Dokki");
  await userEvent.type(field("Street"), "Tahrir");
  await userEvent.type(field("Building or villa number"), "7");
}

it("sends a new address, and nothing for what she left empty", async () => {
  page.reply([home]);
  open();
  await fillIn();
  await userEvent.type(field("Another mobile number (optional)"), "٠١١٩٨٧٦٥٤٣٢");
  await press("Save address");

  await waitFor(() => expect(onSaved).toHaveBeenCalledExactlyOnceWith([home]));
  expect(await page.sent()).toEqual({
    call: "POST /api/v1/me/addresses",
    body: {
      governorateId: 2,
      city: "Dokki",
      area: null,
      street: "Tahrir",
      building: "7",
      floor: null,
      apartment: null,
      landmark: null,
      label: null,
      extraPhone: "1198765432",
    },
  });
});

it("starts with what is saved and replaces the whole address", async () => {
  page.reply([home]);
  open(home);
  expect(governorate()).toHaveDisplayValue("Cairo");
  expect(field("Address name (optional)")).toHaveValue("Home");
  expect(field("Another mobile number (optional)")).toHaveValue("1198765432");
  await userEvent.clear(field("Floor (optional)"));
  await press("Save address");

  await waitFor(() => expect(onSaved).toHaveBeenCalled());
  const { call, body } = await page.sent();
  expect(call).toBe("PUT /api/v1/me/addresses/11");
  expect(body).toMatchObject({ governorateId: 1, floor: null, apartment: "9", label: "Home" });
});

it("names every missing field and goes to the first", async () => {
  open();
  await press("Save address");

  await waitFor(() => expect(governorate()).toHaveFocus());
  expect(governorate()).toHaveAccessibleDescription("Choose the governorate");
  for (const name of ["City", "Street", "Building or villa number"])
    expect(field(name)).toBeInvalid();
  for (const name of ["Area (optional)", "Another mobile number (optional)"])
    expect(field(name)).toBeValid();
  expect(page.network).not.toHaveBeenCalled();
});

it("refuses a number that is no Egyptian mobile", async () => {
  open();
  await fillIn();
  await userEvent.type(field("Another mobile number (optional)"), "223456789");
  await press("Save address");
  await waitFor(() => expect(field("Another mobile number (optional)")).toHaveFocus());
  expect(screen.getByText("Enter a valid Egyptian mobile number")).toBeInTheDocument();
  expect(page.network).not.toHaveBeenCalled();
});

it("says at the field what the server refuses", async () => {
  page.refuse(400, { code: "VALIDATION_FAILED", errors: { landmark: ["x"], street: ["x"] } });
  open(home);
  await press("Save address");
  await waitFor(() => expect(field("Street")).toBeInvalid());
  expect(field("Street")).toHaveFocus();
  expect(field("Landmark (optional)")).toBeInvalid();
  expect(screen.queryByRole("alert")).toBeNull();
  expect(onSaved).not.toHaveBeenCalled();
});

it("asks for another governorate when hers is not served any more", async () => {
  open(old);
  expect(governorate()).toHaveDisplayValue("Choose the governorate");
  expect(
    screen.getByText("We don’t deliver to Alexandria for now. Choose another"),
  ).toBeInTheDocument();
  await press("Save address");
  await waitFor(() => expect(governorate()).toBeInvalid());
  expect(page.network).not.toHaveBeenCalled();
});

it("asks for another governorate when the shop stopped delivering while she typed", async () => {
  page.refuse(409, { code: "GOVERNORATE_NOT_SERVED" });
  open(home);
  await press("Save address");
  await waitFor(() => expect(governorate()).toBeInvalid());
  expect(governorate()).toHaveFocus();
  expect(screen.getByText("We don’t deliver there for now. Choose another")).toBeInTheDocument();
  expect(field("Street")).toHaveValue("Tayaran Street");
  expect(onOutdated).toHaveBeenCalledOnce();
});

it.each([
  [409, "ADDRESS_LIMIT", "You have 10 addresses, which is the most"],
  [404, "ADDRESS_NOT_FOUND", "This address no longer exists"],
  [400, "VALIDATION_FAILED", "We couldn’t complete your request"], // Of no field she can see.
  [500, "INTERNAL_ERROR", "We couldn’t complete your request"],
])("keeps what she typed when the save fails: %s %s", async (status, code, text) => {
  page.refuse(status, { code });
  open(home);
  await press("Save address");
  expect(await screen.findByRole("alert")).toHaveTextContent(text);
  expect(field("Street")).toHaveValue("Tayaran Street");
  expect(onSaved).not.toHaveBeenCalled();
});
