import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, it } from "vitest";
import { accountPage, mona, press } from "./accountPage";
import { ProfileForm } from "./ProfileForm";

let page: ReturnType<typeof accountPage>;
beforeEach(() => {
  page = accountPage();
});

const field = (name: string) => screen.getByRole("textbox", { name });

it("shows what her account has", () => {
  page.open(<ProfileForm locale="en" profile={mona} />);
  expect(field("Full name")).toHaveValue("منى أحمد");
  expect(screen.getByRole("combobox", { name: "Day" })).toHaveValue("08");
  expect(screen.getByRole("combobox", { name: "Year" })).toHaveValue("1994");
  expect(screen.getByRole("radio", { name: "Female" })).toBeChecked();
  expect(field("Email (optional)")).toHaveValue("mona@example.com");
  expect(screen.getByRole("radio", { name: "العربية" })).toBeChecked();
});

it("saves her changes, an emptied email too, and says so", async () => {
  page.reply({ ...mona, fullName: "Mona Ahmed", email: null, preferredLocale: "En" });
  page.open(<ProfileForm locale="en" profile={mona} />);
  await userEvent.clear(field("Full name"));
  await userEvent.type(field("Full name"), " Mona Ahmed ");
  await userEvent.clear(field("Email (optional)"));
  await userEvent.click(screen.getByRole("radio", { name: "English" }));
  await press("Save changes");

  expect(await screen.findByText("Your details are saved")).toBeInTheDocument();
  expect(await page.sent()).toEqual({
    call: "PUT /api/v1/me",
    body: {
      fullName: " Mona Ahmed ",
      dateOfBirth: "1994-03-08",
      gender: "Female",
      email: null,
      preferredLocale: "En",
    },
  });
  // As the server keeps it, without the spaces.
  expect(field("Full name")).toHaveValue("Mona Ahmed");
});

it("asks for a name before it sends anything", async () => {
  page.open(<ProfileForm locale="en" profile={mona} />);
  await userEvent.clear(field("Full name"));
  await press("Save changes");
  await waitFor(() => expect(field("Full name")).toBeInvalid());
  expect(field("Full name")).toHaveFocus();
  expect(page.network).not.toHaveBeenCalled();
});

it.each([
  ["VALIDATION_FAILED", { email: ["EMAIL_INVALID"] }, "Email (optional)"],
  ["VALIDATION_FAILED", { fullName: ["TOO_SHORT"] }, "Full name"],
])("says at the field what the server refuses: %s %o", async (code, errors, name) => {
  page.refuse(400, { code, errors });
  page.open(<ProfileForm locale="en" profile={mona} />);
  await press("Save changes");
  await waitFor(() => expect(field(name)).toBeInvalid());
  expect(field(name)).toHaveFocus();
  expect(screen.queryByRole("alert")).toBeNull();
});

it("says at the date that she is too young", async () => {
  page.refuse(409, { code: "AGE_TOO_YOUNG" });
  page.open(<ProfileForm locale="en" profile={mona} />);
  await press("Save changes");
  expect(await screen.findByText("You must be at least 13")).toBeInTheDocument();
  expect(screen.getByRole("combobox", { name: "Day" })).toHaveFocus();
});

it("keeps what she typed when the save fails", async () => {
  page.refuse(500, { code: "INTERNAL_ERROR" });
  page.open(<ProfileForm locale="en" profile={mona} />);
  await userEvent.type(field("Full name"), "ة");
  await press("Save changes");
  expect(await screen.findByRole("alert")).toHaveTextContent("We couldn’t complete your request");
  expect(field("Full name")).toHaveValue("منى أحمدة");
});

it("follows her account when it changes elsewhere, but not over what she is typing", async () => {
  const { rerender } = page.open(<ProfileForm locale="en" profile={mona} />);
  await userEvent.type(field("Full name"), "!");
  rerender(<ProfileForm locale="en" profile={{ ...mona, fullName: "Mona", email: null }} />);
  await waitFor(() => expect(field("Email (optional)")).toHaveValue(""));
  expect(field("Full name")).toHaveValue("منى أحمد!");
});
