import { ApiProvider } from "@dar-khadija/api-client";
import "@testing-library/jest-dom/vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import messages from "../../../../../packages/i18n/src/messages/ar.json";
import { SignInForm } from "./SignInForm";

vi.mock("@dar-khadija/motion", () => ({
  RevealWords: ({ children, tabIndex }: { children: string; tabIndex?: number }) => (
    <h1 tabIndex={tabIndex}>{children}</h1>
  ),
}));
vi.mock("@/lib/auth/use-sign-in", () => ({ useSignIn: () => vi.fn() }));

const network = vi.fn<() => Promise<Response>>();

function answer(code: string, lockoutEndsAt?: string) {
  network.mockImplementation(async () =>
    Response.json({ title: code, status: 429, code, traceId: "t", lockoutEndsAt }, { status: 429 }),
  );
}

const button = () => screen.getByRole("button", { name: "دخول" });
const announced = () => screen.getByRole("status").textContent;
const pass = (time: number) => act(() => vi.advanceTimersByTimeAsync(time));
/** One by one, because React draws only after each act. */
async function passSeconds(count: number) {
  for (let second = 0; second < count; second++) await pass(1000);
}
const type = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label, { exact: true }), { target: { value } });

async function trySigningIn() {
  type("البريد الإلكتروني", "mona@example.com");
  type("كلمة المرور", "not-her-password");
  fireEvent.click(button());
  await pass(10);
}

beforeEach(() => {
  vi.useFakeTimers({ now: new Date("2026-12-15T08:30:00Z") });
  render(
    <NextIntlClientProvider locale="ar" messages={messages} timeZone="Africa/Cairo">
      <ApiProvider baseUrl="https://api.test" fetch={network}>
        <SignInForm />
      </ApiProvider>
    </NextIntlClientProvider>,
  );
});

afterEach(() => {
  vi.useRealTimers();
  network.mockReset();
});

it("counts down to the end of the lockout, then allows a new try", async () => {
  answer("AUTH_LOCKED", "2026-12-15T08:44:52Z");
  await trySigningIn();

  expect(screen.getByText("يمكن المحاولة مرة أخرى بعد ١٤:٥٢ دقيقة")).toBeVisible();
  expect(button()).toBeDisabled();
  expect(screen.getByRole("heading", { level: 1 }), "not lost with the button").toHaveFocus();
  const start = announced();
  expect(start).toBe("تم إيقاف الدخول مؤقتاً. يمكن المحاولة مرة أخرى بعد ١٥ دقيقة.");

  await passSeconds(1);
  expect(screen.getByText("يمكن المحاولة مرة أخرى بعد ١٤:٥١ دقيقة")).toBeVisible();
  await passSeconds(14 * 60 + 50);
  expect(screen.getByText("يمكن المحاولة مرة أخرى بعد ٠٠:٠١ دقيقة")).toBeVisible();
  expect(announced(), "nothing is announced in between").toBe(start);

  await passSeconds(1);
  expect(announced()).toBe("يمكنك المحاولة الآن");
  expect(button()).toBeEnabled();

  answer("AUTH_INVALID_CREDENTIALS");
  await trySigningIn();
  expect(network).toHaveBeenCalledTimes(2);
  expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("تسجيل الدخول");
});

it.each([
  ["the device's clock is behind", "2026-12-15T09:30:00Z"],
  ["the answer does not say when it ends", undefined],
])("never counts down from more than 15 minutes when %s", async (_, lockoutEndsAt) => {
  answer("AUTH_LOCKED", lockoutEndsAt);
  await trySigningIn();
  await passSeconds(1);

  expect(screen.getByText("يمكن المحاولة مرة أخرى بعد ١٤:٥٩ دقيقة")).toBeVisible();
});

it("lets another admin sign in while one account is locked", async () => {
  answer("AUTH_LOCKED", "2026-12-15T08:45:00Z");
  await trySigningIn();

  type("البريد الإلكتروني", "sara@example.com");
  expect(button()).toBeEnabled();
  type("البريد الإلكتروني", " Mona@Example.com ");
  expect(button()).toBeDisabled();
});
