import { ApiProvider } from "@dar-khadija/api-client";
import { render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { expect, it, vi } from "vitest";
import messages from "../../../packages/i18n/src/messages/ar.json";
import { useReadOnly, WriteAccess } from "./write-access";

function Probe() {
  return <p>{useReadOnly() ? "view only" : "can change"}</p>;
}

function open(permissions: string[] | null) {
  const network = vi.fn(async () =>
    permissions === null
      ? new Promise<Response>(() => {}) // Still asking who she is.
      : Response.json({ id: 1, permissions }),
  );
  render(
    <NextIntlClientProvider locale="ar" messages={messages}>
      <ApiProvider baseUrl="https://api.test" fetch={network}>
        <WriteAccess permission="catalog.write" notice="dashboard.catalog.readOnly">
          <Probe />
        </WriteAccess>
      </ApiProvider>
    </NextIntlClientProvider>,
  );
}

const notice = "عرض فقط";

it("lets someone with the write permission change things, without a notice", async () => {
  open(["catalog.read", "catalog.write"]);

  expect(await screen.findByText("can change")).toBeVisible();
  expect(screen.queryByText(notice)).toBeNull();
});

it("makes everything view only for someone who may only look, and says why", async () => {
  open(["catalog.read"]);

  expect(await screen.findByText("view only")).toBeVisible();
  expect(screen.getByText(notice)).toBeVisible();
  expect(screen.getByText(/تعديل الكتالوج/)).toBeVisible();
});

it("decides nothing until it knows who she is", () => {
  open(null);

  expect(screen.getByText("can change")).toBeVisible();
  expect(screen.queryByText(notice)).toBeNull();
});

it("can be changed without a provider, as in the screens' own tests", () => {
  render(<Probe />);

  expect(screen.getByText("can change")).toBeVisible();
});
