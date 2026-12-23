import { ApiProvider, type components } from "@dar-khadija/api-client";
import { LocaleProvider } from "@dar-khadija/ui";
import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import type { ReactElement, ReactNode } from "react";
import { vi } from "vitest";
import ar from "../../../../packages/i18n/src/messages/ar.json";
import en from "../../../../packages/i18n/src/messages/en.json";
import type { Profile } from "@/lib/auth/useProfile";

type Problem = Partial<components["schemas"]["Problem"]>;

export const NOW = new Date("2026-12-23T10:00:00Z").getTime();

export const mona: Profile = {
  fullName: "منى أحمد",
  phone: "+201012345678",
  dateOfBirth: "1994-03-08",
  gender: "Female",
  email: "mona@example.com",
  preferredLocale: "Ar",
};

/** For tests: a part of the account page in front of an API whose answers are queued one by one. */
export function accountPage() {
  const network = vi.fn<(request: Request) => Promise<Response>>();
  return {
    network,
    open: (part: ReactElement, locale: "ar" | "en" = "en") =>
      render(part, {
        wrapper: ({ children }: { children: ReactNode }) => (
          <NextIntlClientProvider locale={locale} messages={{ ar, en }[locale]} timeZone="UTC">
            <LocaleProvider locale={locale}>
              <ApiProvider baseUrl="https://shop.example" fetch={network}>
                {children}
              </ApiProvider>
            </LocaleProvider>
          </NextIntlClientProvider>
        ),
      }),
    reply: (body: unknown) =>
      network.mockResolvedValueOnce(
        body === null ? new Response(null, { status: 204 }) : Response.json(body),
      ),
    refuse: (status: number, problem: Problem) =>
      network.mockResolvedValueOnce(
        Response.json({ title: "Refused", traceId: "t", status, ...problem }, { status }),
      ),
    /** What the last call sent, and where. */
    async sent() {
      const request = network.mock.lastCall?.[0];
      const text = await request?.clone().text();
      return {
        call: `${request?.method} ${new URL(request?.url ?? "").pathname}`,
        body: text ? (JSON.parse(text) as unknown) : undefined,
      };
    },
  };
}

export const codeSent = { challengeId: "first", resendAfterSeconds: 60, expiresInSeconds: 300 };
export const press = (name: string) => userEvent.click(screen.getByRole("button", { name }));
export const codeField = () => screen.getByRole("textbox", { name: "Verification code" });
export const typeCode = (digits: string) =>
  fireEvent.change(codeField(), { target: { value: digits } });
