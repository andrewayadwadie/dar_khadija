import { ApiProvider, type components } from "@dar-khadija/api-client";
import { LocaleProvider } from "@dar-khadija/ui";
import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import type { ReactElement, ReactNode } from "react";
import { vi } from "vitest";
import ar from "../../../../packages/i18n/src/messages/ar.json";
import en from "../../../../packages/i18n/src/messages/en.json";
import type { Address } from "@/lib/auth/useAddresses";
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

export const governorates = [
  { id: 1, name: "Cairo", shippingFee: 50, deliveryDaysMin: 1, deliveryDaysMax: 3 },
  { id: 2, name: "Giza", shippingFee: 50, deliveryDaysMin: 1, deliveryDaysMax: 3 },
];

export const home: Address = {
  id: 11,
  label: "Home",
  governorateId: 1,
  governorate: "Cairo",
  city: "Nasr City",
  area: "Seventh District",
  street: "Tayaran Street",
  building: "12",
  floor: "4",
  apartment: "9",
  landmark: "Next to the pharmacy",
  extraPhone: "+201198765432",
  isDefault: true,
  deliverable: true,
};

/** Only what an address needs, and no longer deliverable. */
export const old: Address = {
  id: 12,
  label: null,
  governorateId: 3,
  governorate: "Alexandria",
  city: "Smouha",
  area: null,
  street: "Fawzy Moaz",
  building: "3",
  floor: null,
  apartment: null,
  landmark: null,
  extraPhone: null,
  isDefault: false,
  deliverable: false,
};

/** An answer that depends on what was asked. */
type Answer = (request: Request) => unknown;

const callOf = (request: Request) => `${request.method} ${new URL(request.url).pathname}`;

/** For tests: a part of the account page in front of an API whose answers are queued one by one. */
export function accountPage() {
  const always = new Map<string, unknown>();
  const network = vi.fn<(request: Request) => Promise<Response>>((request) => {
    const call = callOf(request);
    if (!always.has(call)) throw new Error(`Nothing answers ${call}`);
    const body = always.get(call);
    return Promise.resolve(
      Response.json(typeof body === "function" ? (body as Answer)(request) : body),
    );
  });
  return {
    network,
    /** Answers every such call that has no answer in the queue. For calls that go out together. */
    always: (call: string, body: unknown) => always.set(call, body),
    /** What every such call sent. */
    bodies: async (call: string) =>
      Promise.all(
        network.mock.calls
          .filter(([request]) => callOf(request) === call)
          .map(([request]) => request.clone().json() as Promise<Record<string, unknown>>),
      ),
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
        call: request && callOf(request),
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
