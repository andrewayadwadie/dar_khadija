import { ApiProvider } from "@dar-khadija/api-client";
import { LocaleProvider } from "@dar-khadija/ui";
import { QueryClient, QueryClientContext } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import { useContext, useState } from "react";
import { expect, it, vi } from "vitest";
import messages from "../../../../packages/i18n/src/messages/ar.json";
import { CustomerPicker, type PickedCustomer } from "./CustomerPicker";

const found = [
  { id: 1, name: "منى أحمد", phone: "+201001234567" },
  { id: 2, name: "منى أحمد", phone: "+201117654321" },
];

function open(answer: () => Response) {
  const asked: { method: string; url: string; body: unknown }[] = [];
  const onChange = vi.fn();
  let client: QueryClient | undefined;
  function Sample() {
    const [value, setValue] = useState<PickedCustomer[]>([{ id: 9, name: "هدى" }]);
    client = useContext(QueryClientContext);
    return (
      <CustomerPicker
        label="العميلات"
        max={200}
        value={value}
        onChange={(next) => {
          setValue(next);
          onChange(next);
        }}
      />
    );
  }
  render(
    <NextIntlClientProvider locale="ar" messages={messages}>
      <LocaleProvider locale="ar">
        <ApiProvider
          baseUrl="https://api.test"
          fetch={async (input) => {
            const request = input as Request;
            asked.push({ method: request.method, url: request.url, body: await request.json() });
            return answer();
          }}
        >
          <Sample />
        </ApiProvider>
      </LocaleProvider>
    </NextIntlClientProvider>,
  );
  const keys = () =>
    JSON.stringify(
      client
        ?.getQueryCache()
        .getAll()
        .map((each) => each.queryKey),
    );
  return { asked, onChange, keys };
}
const field = () => screen.getByRole("combobox", { name: "العميلات" });

it("tells customers with one name apart by their phones, and keeps only their names", async () => {
  const { asked, onChange, keys } = open(() => Response.json(found));
  // Nothing is asked before she types.
  expect(asked).toEqual([]);
  await userEvent.type(field(), "منى");
  const second = await screen.findByRole("option", { name: /\+201117654321/ });
  expect(screen.getByText("+201117654321")).toHaveAttribute("dir", "ltr");
  fireEvent.click(second);
  expect(onChange).toHaveBeenLastCalledWith([
    { id: 9, name: "هدى" },
    { id: 2, name: "منى أحمد" },
  ]);
  // What she typed is in the body alone: not in the address, and not in the key of the answer.
  expect(asked).toEqual([
    { method: "POST", url: "https://api.test/api/v1/admin/customers/search", body: { q: "منى" } },
  ]);
  expect(keys()).toContain("dashboard-customers");
  expect(keys()).not.toContain("منى");
});

it("asks again for the same name after a failure", async () => {
  let fails = true;
  const { asked } = open(() =>
    fails ? Response.json({}, { status: 400 }) : Response.json(found.slice(0, 1)),
  );
  await userEvent.type(field(), "منى");
  const retry = await screen.findByRole("button", { name: "إعادة المحاولة" });
  fails = false;
  fireEvent.click(retry);
  await waitFor(() => expect(screen.getByRole("option", { name: /منى أحمد/ })).toBeInTheDocument());
  expect(asked.map(({ body }) => body)).toEqual([{ q: "منى" }, { q: "منى" }]);
});
