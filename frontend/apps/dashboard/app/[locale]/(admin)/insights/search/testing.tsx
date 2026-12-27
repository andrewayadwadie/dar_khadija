import { ApiProvider } from "@dar-khadija/api-client";
import { LocaleProvider } from "@dar-khadija/ui";
import { render } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import type { ReactNode } from "react";
import messages from "../../../../../../../packages/i18n/src/messages/ar.json";
import { ToastProvider } from "@/components/ToastProvider";
import { ReadOnlyForTests } from "@/lib/write-access";

export const texts = messages.dashboard.insights;
export const dates = messages.dashboard.period;
export const errors = messages.dashboard.errors;

export interface Call {
  method: string;
  path: string;
  query: Record<string, string>;
  body: unknown;
}

/** Draws a part of the page with an API that answers from "answer" and keeps what it was asked. */
export function show(
  children: ReactNode,
  answer: (call: Call) => unknown,
  { readOnly = false } = {},
) {
  const calls: Call[] = [];
  const fetch = async (request: Request) => {
    const url = new URL(request.url);
    const call: Call = {
      method: request.method,
      path: url.pathname.replace("/api/v1/admin", ""),
      query: Object.fromEntries(url.searchParams),
      body: request.method === "GET" ? undefined : await request.json().catch(() => undefined),
    };
    calls.push(call);
    const given = answer(call);
    return given instanceof Response ? given : Response.json(given);
  };
  render(
    <NextIntlClientProvider locale="ar" messages={messages} timeZone="Africa/Cairo">
      <LocaleProvider locale="ar">
        <ToastProvider>
          <ApiProvider baseUrl="https://api.test" fetch={fetch}>
            {readOnly ? <ReadOnlyForTests>{children}</ReadOnlyForTests> : children}
          </ApiProvider>
        </ToastProvider>
      </LocaleProvider>
    </NextIntlClientProvider>,
  );
  /** The bodies that were sent, without the reads. */
  return {
    calls,
    writes: () =>
      calls
        .filter(({ method }) => method !== "GET")
        .map(({ method, path, body }) => ({ method, path, body })),
  };
}

export const problem = (status: number, code: string, errors?: Record<string, string[]>) =>
  Response.json({ title: code, status, code, traceId: "t", errors }, { status });
