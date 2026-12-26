import { screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { leaveAccount } from "@/lib/auth/leaveAccount";
import { accountPage, codeField, codeSent, mona, NOW, press, typeCode } from "./accountPage";
import { DeleteAccount } from "./DeleteAccount";

vi.mock("@/lib/auth/leaveAccount", () => ({ leaveAccount: vi.fn() }));

let page: ReturnType<typeof accountPage>;
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date", "setInterval", "clearInterval"], now: NOW });
  sessionStorage.clear();
  page = accountPage();
});
afterEach(() => {
  vi.useRealTimers();
  vi.clearAllMocks();
});

const last = "Delete my account for good";

async function sendCode() {
  page.reply(codeSent);
  await press("Delete account");
  await press("Send the code");
  await waitFor(codeField);
}

it("says what is erased and that it is final before a code is sent", async () => {
  page.open(<DeleteAccount locale="en" phone={mona.phone} />);
  await press("Delete account");
  const warning = screen.getByRole("alert");
  expect(warning).toHaveTextContent("This is final");
  expect(warning).toHaveTextContent(
    "your details, addresses, bag, favourites, comments and messages to us",
  );
  expect(warning).toHaveTextContent("The stars you gave stay, without your name.");
  expect(page.network).not.toHaveBeenCalled();

  await press("Cancel");
  expect(screen.queryByRole("alert")).toBeNull();
});

it("deletes the account only on the last button, not on the sixth digit", async () => {
  page.open(<DeleteAccount locale="en" phone={mona.phone} />);
  await sendCode();
  expect((await page.sent()).call).toBe("POST /api/v1/me/deletion/code");
  expect(screen.getByText(/This is final/)).toBeInTheDocument();
  expect(screen.getByText("+20 1012345678")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: last })).toBeDisabled();

  typeCode("482913");
  expect(page.network).toHaveBeenCalledTimes(1);

  page.reply(null);
  await press(last);
  await waitFor(() => expect(leaveAccount).toHaveBeenCalledExactlyOnceWith("en"));
  expect(await page.sent()).toEqual({
    call: "POST /api/v1/me/deletion",
    body: { challengeId: "first", code: "482913" },
  });
});

it("deletes nothing on a wrong code", async () => {
  page.open(<DeleteAccount locale="en" phone={mona.phone} />);
  await sendCode();
  page.refuse(400, { code: "OTP_INVALID", attemptsLeft: 4 });
  typeCode("111111");
  await press(last);
  await waitFor(() => expect(codeField()).toHaveValue(""));
  expect(screen.getByText(/4 tries left/)).toBeInTheDocument();
  expect(leaveAccount).not.toHaveBeenCalled();
});

it("says why no code was sent", async () => {
  page.refuse(429, { code: "OTP_RATE_LIMITED", retryAfterSeconds: 1500 });
  page.open(<DeleteAccount locale="en" phone={mona.phone} />);
  await press("Delete account");
  await press("Send the code");
  expect(await screen.findByText(/Try again in 25 minutes/)).toBeInTheDocument();
});

it("deletes nothing while an order is open, and leads to it", async () => {
  page.refuse(409, { code: "ORDER_OPEN" });
  page.open(<DeleteAccount locale="en" phone={mona.phone} />);
  await press("Delete account");
  await press("Send the code");
  expect(await screen.findByText(/You still have an open order/)).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "My orders" })).toHaveAttribute(
    "href",
    "/en/account/orders",
  );
  expect(screen.queryByRole("textbox")).toBeNull();
});

it("says the same when she ordered after the code was sent", async () => {
  page.open(<DeleteAccount locale="en" phone={mona.phone} />);
  await sendCode();
  page.refuse(409, { code: "ORDER_OPEN" });
  typeCode("482913");
  await press(last);
  expect(await screen.findByText(/You still have an open order/)).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "My orders" })).toBeInTheDocument();
  expect(leaveAccount).not.toHaveBeenCalled();
});

it("lets her stop at the code, and forgets it", async () => {
  page.open(<DeleteAccount locale="en" phone={mona.phone} />);
  await sendCode();
  await press("Cancel");
  expect(screen.queryByRole("textbox")).toBeNull();
  expect(sessionStorage).toHaveLength(0);
});
