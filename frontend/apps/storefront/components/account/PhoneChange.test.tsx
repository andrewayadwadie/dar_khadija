import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { accountPage, codeField, codeSent, mona, NOW, press, typeCode } from "./accountPage";
import { PhoneChange } from "./PhoneChange";

let page: ReturnType<typeof accountPage>;
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date", "setInterval", "clearInterval"], now: NOW });
  sessionStorage.clear();
  page = accountPage();
});
afterEach(() => vi.useRealTimers());

const NEW = "1198765432";
const phoneField = () => screen.getByRole("textbox", { name: "New mobile number" });

async function sendCode() {
  page.reply(codeSent);
  await press("Change number");
  await userEvent.type(phoneField(), "0" + NEW);
  await press("Send code");
  await waitFor(codeField);
}

it("shows her number from left to right", () => {
  page.open(<PhoneChange locale="ar" phone={mona.phone} />, "ar");
  expect(screen.getByText("+20 10 1234 5678")).toHaveAttribute("dir", "ltr");
});

it("sends the code to the new number and changes it on the sixth digit", async () => {
  page.open(<PhoneChange locale="en" phone={mona.phone} />);
  await sendCode();
  expect(await page.sent()).toEqual({
    call: "POST /api/v1/me/phone/code",
    body: { newPhone: NEW },
  });
  expect(screen.getByRole("heading", { name: "Mobile number" })).toHaveFocus();
  expect(screen.getByText(`+20 ${NEW}`)).toBeInTheDocument();

  page.reply({ ...mona, phone: `+20${NEW}` });
  typeCode("482913");
  expect(await screen.findByText(/Your number is changed/)).toBeInTheDocument();
  expect(await page.sent()).toEqual({
    call: "POST /api/v1/me/phone",
    body: { challengeId: "first", code: "482913" },
  });
  expect(screen.queryByRole("textbox")).toBeNull();
  expect(sessionStorage).toHaveLength(0);
});

it("says at the field that it is her number already", async () => {
  page.refuse(400, { code: "VALIDATION_FAILED", errors: { newPhone: ["SAME"] } });
  page.open(<PhoneChange locale="en" phone={mona.phone} />);
  await press("Change number");
  await press("Send code");
  await waitFor(() =>
    expect(phoneField()).toHaveAccessibleDescription("This is already your number"),
  );
});

it("asks for another number when an account has this one, which only the code tells", async () => {
  page.open(<PhoneChange locale="en" phone={mona.phone} />);
  await sendCode();
  page.refuse(409, { code: "PHONE_TAKEN" });
  typeCode("482913");
  expect(await screen.findByRole("alert")).toHaveTextContent("Another account uses this number");
  expect(phoneField()).toHaveValue(NEW);
});

it("says how many tries are left after a wrong code", async () => {
  page.open(<PhoneChange locale="en" phone={mona.phone} />);
  await sendCode();
  page.refuse(400, { code: "OTP_INVALID", attemptsLeft: 4 });
  typeCode("111111");
  expect(await screen.findByRole("alert")).toHaveTextContent("4");
  expect(codeField()).toHaveValue("");
});

it("is still at the code when the browser dropped the page while she was in WhatsApp", async () => {
  const { unmount } = page.open(<PhoneChange locale="en" phone={mona.phone} />);
  await sendCode();
  unmount();
  const again = page.open(<PhoneChange locale="en" phone={mona.phone} />);
  expect(codeField()).toBeInTheDocument();
  again.unmount();

  vi.setSystemTime(NOW + 301_000);
  page.open(<PhoneChange locale="en" phone={mona.phone} />);
  expect(screen.getByRole("button", { name: "Change number" })).toBeInTheDocument();
});

it("lets her keep her number", async () => {
  page.open(<PhoneChange locale="en" phone={mona.phone} />);
  await press("Change number");
  await press("Cancel");
  expect(screen.queryByRole("textbox")).toBeNull();
  expect(page.network).not.toHaveBeenCalled();
});
