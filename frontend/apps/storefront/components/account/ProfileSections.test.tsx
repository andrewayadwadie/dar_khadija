import { screen } from "@testing-library/react";
import { expect, it } from "vitest";
import { accountPage, mona, press } from "./accountPage";
import { ProfileSections } from "./ProfileSections";

it("shows her details, and what she can do with her account", async () => {
  const page = accountPage();
  page.reply(mona);
  page.open(<ProfileSections locale="en" />);
  expect(await screen.findByRole("textbox", { name: "Full name" })).toHaveValue("منى أحمد");
  expect((await page.sent()).call).toBe("GET /api/v1/me");
  expect(screen.getAllByRole("heading", { level: 2 }).map((title) => title.textContent)).toEqual([
    "Personal details",
    "Mobile number",
    "Delete account",
  ]);
});

it("lets her try again when her details cannot be read", async () => {
  const page = accountPage();
  page.refuse(403, { code: "FORBIDDEN" });
  page.open(<ProfileSections locale="en" />);
  expect(await screen.findByRole("alert")).toHaveTextContent("We couldn’t load your details");
  page.reply(mona);
  await press("Try again");
  expect(await screen.findByRole("textbox", { name: "Full name" })).toBeInTheDocument();
});

it("shows no failure when her sign-in is over, because she is asked to sign in", async () => {
  const page = accountPage();
  page.refuse(401, { code: "SESSION_ENDED" });
  page.open(<ProfileSections locale="en" />);
  await expect(screen.findByRole("alert", {}, { timeout: 300 })).rejects.toThrow();
});
