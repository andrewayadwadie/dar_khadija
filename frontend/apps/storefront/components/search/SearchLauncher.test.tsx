import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import { beforeEach, expect, it, vi } from "vitest";
import ar from "../../../../packages/i18n/src/messages/ar.json";
import { SearchLauncher } from "./SearchLauncher";

vi.mock("next/navigation", async (original) => ({
  ...(await original<typeof import("next/navigation")>()),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  usePathname: () => "/ar",
}));

beforeEach(() => {
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
  vi.stubGlobal("matchMedia", () => ({
    matches: false,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
  vi.stubGlobal("fetch", async () =>
    Response.json({ products: [], categories: [], popular: [], didYouMean: null }),
  );
  render(
    <NextIntlClientProvider locale="ar" messages={ar} timeZone="Africa/Cairo">
      <QueryClientProvider client={new QueryClient()}>
        <SearchLauncher
          locale="ar"
          homeHref="/ar"
          searchHref="/ar/search"
          accountHref="/ar/account"
          wishHref="/ar/favorites"
          cartHref="/ar/cart"
        />
        <textarea aria-label="ملاحظات" />
      </QueryClientProvider>
    </NextIntlClientProvider>,
  );
});

const overlay = () => screen.queryByRole("dialog", { name: "البحث في المتجر" });
const headerField = () => screen.getByRole("searchbox");
const icon = () => screen.getByRole("link", { name: "بحث" });

it("is a plain link and a plain form before the overlay's code loads", () => {
  expect(overlay()).not.toBeInTheDocument();
  expect(icon()).toHaveAttribute("href", "/ar/search");
  const form = headerField().closest("form");
  expect(form).toHaveAttribute("action", "/ar/search");
  expect(headerField()).toHaveAttribute("name", "q");
});

it("opens from the icon", async () => {
  await userEvent.click(icon());
  await waitFor(() => expect(overlay()).toBeVisible());
});

it("leaves a press for a new tab to the browser", () => {
  icon().addEventListener("click", (event) => event.preventDefault());
  fireEvent.click(icon(), { metaKey: true });
  expect(overlay()).not.toBeInTheDocument();
});

it("opens from the field and takes along what she typed", async () => {
  fireEvent.input(headerField(), { target: { value: "فستان" } });
  await waitFor(() => expect(overlay()).toBeVisible());
  expect(screen.getByRole("combobox")).toHaveValue("فستان");
  expect(headerField()).toHaveValue("");
});

it.each([
  ["/", { key: "/" }],
  ["the same key in Arabic", { key: "ظ", code: "Slash" }],
])("opens with %s", async (_, key) => {
  fireEvent.keyDown(document.body, key);
  await waitFor(() => expect(overlay()).toBeVisible());
});

it("leaves / to a field she is typing in", async () => {
  await userEvent.type(screen.getByRole("textbox", { name: "ملاحظات" }), "/");
  expect(screen.getByRole("textbox", { name: "ملاحظات" })).toHaveValue("/");
  // As long as an opening would take.
  await import("./SearchOverlay");
  await new Promise((resolve) => setTimeout(resolve, 50));
  expect(overlay()).not.toBeInTheDocument();
});
