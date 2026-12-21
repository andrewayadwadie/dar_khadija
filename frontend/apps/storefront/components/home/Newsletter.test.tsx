import { ApiProvider } from "@dar-khadija/api-client";
import type { Locale } from "@dar-khadija/i18n";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import ar from "../../../../packages/i18n/src/messages/ar.json";
import en from "../../../../packages/i18n/src/messages/en.json";
import { Newsletter } from "./Newsletter";

vi.mock("next-intl/server", async () => {
  const { createTranslator } = await import("next-intl");
  return {
    getTranslations: async ({
      locale,
      namespace,
    }: {
      locale: Locale;
      namespace: "storefront.newsletter";
    }) => createTranslator({ locale, namespace, messages: locale === "ar" ? ar : en }),
  };
});

const section = {
  type: "Newsletter" as const,
  title: "اشتركي في نشرتنا",
  subtitle: "تابعي أحدث الموديلات",
  imageUrl: null,
  buttonText: null,
  buttonLink: null,
};
const reply = (status: number, code: string) =>
  Response.json({ status, code, title: code, traceId: "test" }, { status });

async function form(locale: Locale, send: (request: Request) => Promise<Response>) {
  render(
    <ApiProvider baseUrl="https://api.test" fetch={send}>
      {await Newsletter({ section, first: true, locale })}
    </ApiProvider>,
  );
  const text = (locale === "ar" ? ar : en).storefront.newsletter;
  const phone = screen.getByRole("textbox", { name: text.phone });
  const submit = screen.getByRole("button", { name: text.submit });
  return {
    phone,
    submit,
    text,
    async sendPhone(number: string) {
      fireEvent.change(phone, { target: { value: number } });
      fireEvent.click(submit);
    },
  };
}

it("shows the fixed WhatsApp notice and thanks her for both forms of the same number", async () => {
  const send = vi.fn<(request: Request) => Promise<Response>>(
    async () => new Response(null, { status: 204 }),
  );
  const { phone, submit, text, sendPhone } = await form("ar", send);
  expect(phone).toHaveAttribute("dir", "ltr");
  expect(phone).toHaveAttribute("type", "tel");
  expect(phone).toHaveAttribute("autocomplete", "tel");
  expect(screen.getByText(text.consent)).toBeVisible();
  expect(submit).toHaveClass("bg-secondary");

  for (const [index, number] of ["٠١٢٣٤٥٦٧٨٩٠", "+201234567890"].entries()) {
    await sendPhone(number);
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent(text.thanks));
    expect(phone).toHaveValue("");
    const request = send.mock.calls[index]?.[0];
    if (!request) throw new Error("The form did not send a signup");
    expect(request.method).toBe("POST");
    expect(request.url).toBe("https://api.test/api/v1/newsletter");
    expect(await request.json()).toEqual({ phone: number, locale: "ar" });
  }
});

it("shows the translated field error and then announces the rate-limit message", async () => {
  const send = vi
    .fn<(request: Request) => Promise<Response>>(async () => reply(429, "RATE_LIMITED"))
    .mockResolvedValueOnce(reply(400, "PHONE_INVALID"));
  const { phone, text, sendPhone } = await form("en", send);
  await sendPhone("+442012345678");
  await waitFor(() => expect(phone).toHaveAccessibleDescription(text.invalid));
  expect(phone).toHaveAttribute("aria-invalid", "true");
  expect(screen.getByRole("status")).toHaveTextContent(text.invalid);
  expect(phone).toHaveValue("+442012345678");

  await sendPhone("01234567890");
  await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent(text.rateLimited));
  expect(phone).not.toHaveAttribute("aria-invalid", "true");
});

it("keeps the number available for retry when the request fails", async () => {
  const { phone, text, sendPhone } = await form("en", async () => {
    throw new TypeError("Failed to fetch");
  });
  await sendPhone("01234567890");
  await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent(text.failed));
  expect(phone).toHaveValue("01234567890");
});
