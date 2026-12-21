import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import { useRef } from "react";
import { afterEach, expect, it, vi } from "vitest";
import en from "../../../../packages/i18n/src/messages/en.json";
import { VariantPickerSheet } from "./VariantPickerSheet";

afterEach(() => vi.unstubAllGlobals());

it("updates size availability for each selected colour and announces sold-out options", async () => {
  vi.stubGlobal("matchMedia", () => ({
    matches: false,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
  vi.stubGlobal("fetch", async () =>
    Response.json({
      options: {
        colors: [
          { id: 1, name: "Rose", hex: "pink", available: true },
          { id: 2, name: "Black", hex: "black", available: true },
        ],
        sizes: [
          { id: 1, code: "S", available: true },
          { id: 2, code: "M", available: true },
        ],
      },
      variants: [
        { id: 11, colorId: 1, sizeId: 1, inStock: true, lowStockCount: 2 },
        { id: 12, colorId: 2, sizeId: 2, inStock: true },
      ],
    }),
  );
  const add = vi.fn();
  function Fixture() {
    const anchor = useRef<HTMLButtonElement>(null);
    return (
      <>
        <button ref={anchor}>Open</button>
        <VariantPickerSheet
          anchor={anchor}
          open
          productId={1}
          locale="en"
          price={500}
          onClose={vi.fn()}
          onAdd={add}
        />
      </>
    );
  }
  const query = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <NextIntlClientProvider messages={en} locale="en" timeZone="Africa/Cairo">
      <QueryClientProvider client={query}>
        <Fixture />
      </QueryClientProvider>
    </NextIntlClientProvider>,
  );
  const user = userEvent.setup();
  await user.click(await screen.findByRole("radio", { name: "Rose" }));
  const medium = screen.getByRole("radio", { name: "M, Sold out" });
  expect(medium).toBeDisabled();
  await user.click(screen.getByRole("radio", { name: "S" }));
  expect(screen.getByText("Only 2 left")).toBeVisible();
  await user.click(screen.getByRole("radio", { name: "Black" }));
  expect(screen.getByRole("radio", { name: "S, Sold out" })).toBeDisabled();
  expect(screen.getByRole("button", { name: "Add" })).toBeDisabled();
  await user.click(screen.getByRole("radio", { name: "M" }));
  await user.click(screen.getByRole("button", { name: "Add" }));
  expect(add).toHaveBeenCalledWith(12);
});
