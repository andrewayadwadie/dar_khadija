import { ApiProvider } from "@dar-khadija/api-client";
import { render, screen, waitFor } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { expect, it, vi } from "vitest";
import messages from "../../../../../packages/i18n/src/messages/ar.json";
import { BrandEmailWarning } from "./BrandEmailWarning";

function open(permissions: string[], brandEmail: string | null, status = 200) {
  const network = vi.fn(async (request: Request) =>
    new URL(request.url).pathname.endsWith("/auth/me")
      ? Response.json({ id: 1, permissions })
      : Response.json(
          { contact: { brandEmail, version: 1 }, phones: [], socialLinks: [] },
          { status },
        ),
  );
  render(
    <NextIntlClientProvider locale="ar" messages={messages}>
      <ApiProvider baseUrl="https://api.test" fetch={network}>
        <BrandEmailWarning />
      </ApiProvider>
    </NextIntlClientProvider>,
  );
  return network;
}

const title = "البريد الإلكتروني للبراند غير مضبوط";

it("says so when there is no brand email", async () => {
  open(["settings.read"], null);

  expect(await screen.findByText(title)).toBeVisible();
});

it.each([
  ["a button to the settings for someone who may change them", ["settings.read", "settings.write"]],
  ["no button for someone who may only look", ["settings.read"]],
])("has %s", async (_name, permissions) => {
  open(permissions, null);

  await screen.findByText(title);
  const buttons = screen.queryAllByRole("link", { name: "إضافة البريد" });
  expect(buttons.map((button) => button.getAttribute("href"))).toEqual(
    permissions.includes("settings.write") ? ["/ar/settings/store/contact"] : [],
  );
});

it.each([
  ["the email is set", "hello@example.com", 200],
  ["the settings cannot be read", null, 404],
])("says nothing when %s", async (_name, email, status) => {
  const network = open(["settings.read"], email, status);

  await waitFor(() => expect(network).toHaveBeenCalledTimes(2));
  await new Promise((resolve) => setTimeout(resolve, 20));
  expect(screen.queryByText(title)).not.toBeInTheDocument();
});

it("does not even ask for someone who may not read the settings", async () => {
  const network = open(["orders.read"], null);

  await waitFor(() => expect(network).toHaveBeenCalled());
  await new Promise((resolve) => setTimeout(resolve, 20));
  expect(network).toHaveBeenCalledTimes(1);
});
