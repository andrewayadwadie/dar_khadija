import { ApiProvider, type components } from "@dar-khadija/api-client";
import { LocaleProvider } from "@dar-khadija/ui";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import ar from "../../../../packages/i18n/src/messages/ar.json";
import en from "../../../../packages/i18n/src/messages/en.json";
import { returnFromSignIn } from "@/lib/auth/returnPath";
import type { SignInStep } from "@/lib/auth/signInSteps";
import { fakeShopApi } from "@/lib/shop/fakeShopApi";
import { ShopProvider } from "@/lib/shop/ShopProvider";
import { LoginSteps } from "./LoginSteps";
import type { Policy } from "./ProfileStep";

vi.mock("@/lib/auth/returnPath", () => ({ returnFromSignIn: vi.fn() }));
const refresh = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));

type Problem = Partial<components["schemas"]["Problem"]>;

const network = vi.fn<(request: Request) => Promise<Response>>();
const NOW = new Date("2026-12-23T10:00:00Z").getTime();
const PHONE = "1012345678";

const code: SignInStep = {
  step: "code",
  phone: PHONE,
  challengeId: "first",
  resendAt: NOW + 60_000,
  expiresAt: NOW + 300_000,
};
const profile: SignInStep = { step: "profile", phone: PHONE, registrationToken: "ticket" };

function open(
  at?: SignInStep,
  { policies = ["terms", "privacy"] as Policy[], locale = "en" } = {},
) {
  if (at) sessionStorage.setItem("dk-sign-in", JSON.stringify(at));
  const lang = locale === "ar" ? "ar" : "en";
  return render(
    <NextIntlClientProvider locale={lang} messages={lang === "ar" ? ar : en} timeZone="UTC">
      <LocaleProvider locale={lang}>
        <ApiProvider baseUrl="https://shop.example" fetch={network}>
          <ShopProvider>
            <LoginSteps locale={lang} policies={policies} />
          </ShopProvider>
        </ApiProvider>
      </LocaleProvider>
    </NextIntlClientProvider>,
  );
}

const reply = (body: unknown) => network.mockResolvedValueOnce(Response.json(body));
const refuse = (status: number, problem: Problem) =>
  network.mockResolvedValueOnce(
    Response.json({ title: "Refused", traceId: "t", status, ...problem }, { status }),
  );
const send = (challengeId = "first") =>
  reply({ challengeId, resendAfterSeconds: 60, expiresInSeconds: 300 });

/** What the last call sent, and where. */
async function sent() {
  const request = network.mock.lastCall?.[0];
  return { path: new URL(request?.url ?? "").pathname, body: await request?.clone().json() };
}

const title = (name: string) => screen.findByRole("heading", { level: 1, name });
const field = () => screen.getByRole("textbox", { name: "Verification code" });
const type = (digits: string) => fireEvent.change(field(), { target: { value: digits } });
const press = (name: string) => userEvent.click(screen.getByRole("button", { name }));
const pass = (seconds: number) => act(() => vi.advanceTimersByTimeAsync(seconds * 1000));

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date", "setInterval", "clearInterval"], now: NOW });
  sessionStorage.clear();
  network.mockReset();
  fakeShopApi();
});

afterEach(() => {
  vi.useRealTimers();
  vi.clearAllMocks();
});

describe("the phone", () => {
  it("sends a code and moves to it, with the title in focus", async () => {
    send();
    open();
    await userEvent.type(screen.getByRole("textbox", { name: "Mobile number" }), "0" + PHONE);
    await press("Send code");
    expect(await title("Enter the code")).toHaveFocus();
    expect(screen.getByText(`+20 ${PHONE}`)).toHaveAttribute("dir", "ltr");
    expect(await sent()).toEqual({
      path: "/api/v1/auth/otp/send",
      body: { phone: PHONE, locale: "En" },
    });
  });

  it("says at the field that the number is wrong, and goes back to it", async () => {
    refuse(400, { code: "PHONE_NOT_EGYPTIAN" });
    open();
    await press("Send code");
    const phone = screen.getByRole("textbox", { name: "Mobile number" });
    await waitFor(() =>
      expect(phone).toHaveAccessibleDescription("Enter a valid Egyptian mobile number"),
    );
    expect(phone).toHaveFocus();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it.each([
    [429, { code: "OTP_RATE_LIMITED", retryAfterSeconds: 1500 }, /Try again in 25 minutes/],
    [429, { code: "OTP_COOLDOWN", retryAfterSeconds: 41 }, /Try again in 1 minute\./],
    [429, { code: "RATE_LIMITED" }, /Try again in 1 minute\./],
    [503, { code: "OTP_BUSY" }, /Codes are paused/],
    [502, { code: "OTP_PROVIDER_FAILED" }, /couldn’t send the code on WhatsApp/],
    [500, { code: "INTERNAL_ERROR" }, /couldn’t complete your request/],
  ])("says why no code was sent: %i %o", async (status, problem, text) => {
    refuse(status, problem);
    open();
    await press("Send code");
    expect(await screen.findByRole("alert")).toHaveTextContent(text);
  });

  it("speaks Arabic, and asks for the message in Arabic", async () => {
    refuse(429, { code: "OTP_RATE_LIMITED", retryAfterSeconds: 180 });
    open(undefined, { locale: "ar" });
    await userEvent.type(screen.getByRole("textbox", { name: "رقم الموبايل" }), PHONE);
    await press("أرسلي الرمز");
    expect(await screen.findByRole("alert")).toHaveTextContent("بعد ٣ دقائق");
    expect((await sent()).body).toEqual({ phone: PHONE, locale: "Ar" });
  });
});

describe("the code", () => {
  it("is checked on the sixth digit, once, and signs her in", async () => {
    reply({ status: "signedIn", registrationToken: null, listsFull: false });
    open(code);
    type("٤٨٢٩١");
    expect(network).not.toHaveBeenCalled();
    type("٤٨٢٩١٣");
    type("482913");
    await waitFor(() => expect(returnFromSignIn).toHaveBeenCalledWith("en"));
    expect(network).toHaveBeenCalledOnce();
    expect(await sent()).toEqual({
      path: "/api/v1/auth/otp/verify",
      body: { challengeId: "first", code: "482913" },
    });
    expect(sessionStorage).toHaveLength(0);
  });

  it("asks a new customer for her profile, with the title in focus", async () => {
    reply({ status: "registrationRequired", registrationToken: "ticket", listsFull: null });
    open(code);
    type("482913");
    expect(await title("Complete your profile")).toHaveFocus();
    expect(returnFromSignIn).not.toHaveBeenCalled();
  });

  it("survives a reload, also one while she fetches the code", async () => {
    send();
    const first = open();
    await userEvent.type(screen.getByRole("textbox"), PHONE);
    await press("Send code");
    await title("Enter the code");
    first.unmount();

    await pass(20);
    open();
    expect(await title("Enter the code")).toBeVisible();
    expect(screen.getByText(/another code in/)).toHaveTextContent("00:40");
  });

  it("counts down, and then offers another code", async () => {
    open(code);
    expect(screen.getByText(/another code in/)).toHaveTextContent("01:00");
    await pass(1);
    expect(screen.getByText(/another code in/)).toHaveTextContent("00:59");
    expect(screen.queryByRole("button", { name: "Send a new code" })).toBeNull();
    await pass(59);

    send("second");
    await press("Send a new code");
    expect(await screen.findByText(/another code in/)).toHaveTextContent("01:00");
    expect(field()).toHaveFocus();
    refuse(400, { code: "OTP_INVALID", attemptsLeft: 4 });
    type("111111");
    await screen.findByRole("alert");
    expect((await sent()).body).toEqual({ challengeId: "second", code: "111111" });
  });

  it("says how many tries are left, empties the field and keeps her in it", async () => {
    refuse(400, { code: "OTP_INVALID", attemptsLeft: 3 });
    open(code);
    field().focus();
    type("111111");
    expect(await screen.findByRole("alert")).toHaveTextContent("You have 3 tries left");
    expect(field()).toHaveValue("");
    expect(field()).toHaveFocus();

    refuse(400, { code: "OTP_INVALID", attemptsLeft: 1 });
    type("222222");
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("You have 1 try left"));
  });

  it.each([
    [410, "OTP_LOCKED", /no tries left/],
    [410, "OTP_EXPIRED", /has expired/],
    [403, "CUSTOMER_BLOCKED", /This account can’t sign in/],
  ])("takes no more digits after %i %s", async (status, problem, text) => {
    refuse(status, { code: problem });
    open({ ...code, resendAt: NOW });
    type("111111");
    expect(await screen.findByRole("alert")).toHaveTextContent(text);
    expect(field()).toBeDisabled();
    expect(screen.getByRole("button", { name: "Send a new code" })).toBeEnabled();
  });

  it("says by itself that the time is up", async () => {
    open(code);
    expect(screen.queryByText(/has expired/)).toBeNull();
    await pass(300);
    expect(screen.getByText(/has expired/)).toBeVisible();
    expect(field()).toBeDisabled();
  });

  it("goes back to the number, which is still there", async () => {
    open(code);
    await press("Change number");
    expect(await title("Sign in")).toHaveFocus();
    expect(screen.getByRole("textbox", { name: "Mobile number" })).toHaveValue(PHONE);
    expect(sessionStorage).toHaveLength(0);
  });

  it("says once that not everything fitted, and then goes on", async () => {
    reply({ status: "signedIn", registrationToken: null, listsFull: true });
    open(code);
    type("482913");
    expect(await title("You’re signed in")).toHaveFocus();
    expect(screen.getByText(/Not everything you chose/)).toBeVisible();
    expect(returnFromSignIn).not.toHaveBeenCalled();
    await press("Continue");
    expect(returnFromSignIn).toHaveBeenCalledWith("en");
  });
});

describe("the profile", () => {
  async function fill({ agree = true } = {}) {
    await userEvent.type(screen.getByRole("textbox", { name: "Full name" }), "Mona Adel");
    await userEvent.selectOptions(screen.getByRole("combobox", { name: "Day" }), "14");
    await userEvent.selectOptions(screen.getByRole("combobox", { name: "Month" }), "February");
    await userEvent.selectOptions(screen.getByRole("combobox", { name: "Year" }), "2000");
    await userEvent.click(screen.getByRole("radio", { name: "Female" }));
    if (agree) await userEvent.click(screen.getByRole("checkbox"));
  }

  it("registers her, and leaves nothing behind in the tab", async () => {
    reply({ status: "signedIn", registrationToken: null, listsFull: null });
    open(profile);
    await fill();
    await press("Create account");
    await waitFor(() => expect(returnFromSignIn).toHaveBeenCalledWith("en"));
    expect(await sent()).toEqual({
      path: "/api/v1/auth/register",
      body: {
        registrationToken: "ticket",
        fullName: "Mona Adel",
        dateOfBirth: "2000-02-14",
        gender: "Female",
        email: null,
        agreedToTerms: true,
        locale: "En",
      },
    });
    expect(sessionStorage).toHaveLength(0);
  });

  it("says at each field what is missing, and starts at the first", async () => {
    open(profile);
    await press("Create account");
    const name = screen.getByRole("textbox", { name: "Full name" });
    expect(name).toHaveAccessibleDescription("Enter your name, 2 to 100 characters");
    expect(name).toHaveFocus();
    expect(screen.getByRole("group", { name: "Date of birth" })).toHaveAccessibleDescription(
      "Choose the day, month and year you were born",
    );
    expect(screen.getByRole("radiogroup")).toHaveAccessibleDescription("Choose one");
    expect(screen.getByRole("checkbox")).toHaveAccessibleDescription(/need to agree/);
    expect(network).not.toHaveBeenCalled();
  });

  it("asks for a whole date and a real address", async () => {
    open(profile);
    await fill();
    await userEvent.type(screen.getByRole("textbox", { name: "Email (optional)" }), "mona@home");
    fireEvent.change(screen.getByRole("combobox", { name: "Month" }), { target: { value: "" } });
    await press("Create account");
    expect(screen.getByRole("group", { name: "Date of birth" })).toHaveAccessibleDescription(
      /Choose the day/,
    );
    expect(screen.getByRole("textbox", { name: "Email (optional)" })).toBeInvalid();
    expect(network).not.toHaveBeenCalled();
  });

  it.each([
    [["terms", "privacy"], "I agree to the terms and conditions and the privacy policy", 2],
    [["terms"], "I agree to the terms and conditions", 1],
    [["privacy"], "I agree to the privacy policy", 1],
  ] as [Policy[], string, number][])("asks to agree to %o", (policies, text, count) => {
    open(profile, { policies });
    const box = screen.getByRole("checkbox", { name: text });
    expect(box).toBeRequired();
    const links = within(screen.getByText(/^I agree/)).getAllByRole("link");
    expect(links).toHaveLength(count);
    for (const link of links) expect(link).toHaveAttribute("target", "_blank");
  });

  it("asks for no agreement while no page is published", async () => {
    reply({ status: "signedIn", registrationToken: null, listsFull: null });
    open(profile, { policies: [] });
    expect(screen.queryByRole("checkbox")).toBeNull();
    await fill({ agree: false });
    await press("Create account");
    await waitFor(() => expect(returnFromSignIn).toHaveBeenCalled());
  });

  it("gets the checkbox when a page was published in the meantime", async () => {
    refuse(400, { code: "TERMS_REQUIRED" });
    open(profile, { policies: [] });
    await fill({ agree: false });
    await press("Create account");
    await waitFor(() => expect(refresh).toHaveBeenCalledOnce());
    expect(screen.getByRole("textbox", { name: "Full name" })).toHaveValue("Mona Adel");
  });

  it("says at the date that she is too young, and at any field what the server refuses", async () => {
    refuse(400, { code: "AGE_TOO_YOUNG" });
    open(profile);
    await fill();
    await press("Create account");
    await waitFor(() =>
      expect(screen.getByRole("group", { name: "Date of birth" })).toHaveAccessibleDescription(
        /at least 13/,
      ),
    );
    expect(screen.getByRole("combobox", { name: "Day" })).toHaveFocus();
    expect(screen.queryByRole("alert")).toBeNull();

    refuse(400, { code: "VALIDATION_FAILED", errors: { email: ["EMAIL_INVALID"] } });
    await press("Create account");
    await waitFor(() =>
      expect(screen.getByRole("textbox", { name: "Email (optional)" })).toBeInvalid(),
    );
  });

  it.each([
    [410, "REGISTRATION_EXPIRED", /too long since you confirmed/],
    [409, "PHONE_TAKEN", /already has an account/],
  ])("starts again after %i %s, with her number", async (status, problem, text) => {
    refuse(status, { code: problem });
    open(profile);
    await fill();
    await press("Create account");
    expect(await title("Sign in")).toHaveFocus();
    expect(screen.getByRole("alert")).toHaveTextContent(text);
    expect(screen.getByRole("textbox", { name: "Mobile number" })).toHaveValue(PHONE);
  });
});

it("sends a customer who is signed in already back where she came from", async () => {
  fakeShopApi({ isCustomer: true });
  open(code);
  await waitFor(() => expect(returnFromSignIn).toHaveBeenCalledWith("en"));
  expect(sessionStorage).toHaveLength(0);
});

it("starts at the beginning when what the tab kept makes no sense", async () => {
  sessionStorage.setItem("dk-sign-in", '{"step":"code","phone":5}');
  open();
  expect(await title("Sign in")).toBeVisible();
});
