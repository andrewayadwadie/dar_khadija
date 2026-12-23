import { ApiProvider } from "@dar-khadija/api-client";
import { LocaleProvider } from "@dar-khadija/ui";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import ar from "../../../packages/i18n/src/messages/ar.json";
import { fakeShopApi } from "@/lib/shop/fakeShopApi";
import { ShopProvider } from "@/lib/shop/ShopProvider";
import { ShopHeader } from "./ShopHeader";

const push = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", async (original) => ({
  ...(await original<typeof import("next/navigation")>()),
  usePathname: () => "/ar/products/abaya",
  useRouter: () => ({ push, replace: vi.fn(), prefetch: vi.fn() }),
}));

beforeEach(() => {
  push.mockReset();
  window.history.replaceState(null, "", "/ar/products/abaya?color=black");
});
afterEach(() => window.history.replaceState(null, "", "/"));

function show(isCustomer: boolean) {
  fakeShopApi({ isCustomer });
  render(
    <NextIntlClientProvider messages={ar} locale="ar" timeZone="Africa/Cairo">
      <LocaleProvider locale="ar">
        <ApiProvider baseUrl="">
          <ShopProvider>
            <ShopHeader
              locale="ar"
              homeHref="/ar"
              searchHref="/ar/search"
              accountHref="/ar/account"
              wishHref="/ar/favorites"
              cartHref="/ar/cart"
              signInLabel="تسجيل الدخول"
            />
          </ShopProvider>
        </ApiProvider>
      </LocaleProvider>
    </NextIntlClientProvider>,
  );
}

/** The header's own; the closed menu has another. */
function signInLink() {
  const [link] = screen.getAllByRole("link", { name: "تسجيل الدخول" });
  if (!link) throw new Error("No link to the sign-in");
  return link;
}

it("leads a guest to the sign-in, and from there back to what she is looking at", async () => {
  show(false);
  const link = signInLink();
  // Works without the script too, for example in a new tab.
  expect(link).toHaveAttribute("href", "/ar/login?returnTo=%2Far%2Fproducts%2Fabaya");
  fireEvent.click(link);
  expect(push).toHaveBeenCalledWith("/ar/login?returnTo=%2Far%2Fproducts%2Fabaya%3Fcolor%3Dblack");
});

it("leaves a click that opens a new tab to the browser", () => {
  show(false);
  const link = signInLink();
  link.addEventListener("click", (event) => event.preventDefault());
  fireEvent.click(link, { metaKey: true });
  expect(push).not.toHaveBeenCalled();
});

it("leads a customer to her account", async () => {
  show(true);
  await waitFor(() => expect(screen.queryByRole("link", { name: "تسجيل الدخول" })).toBeNull());
  expect(screen.getAllByRole("link", { name: "حسابي" })[0]).toHaveAttribute("href", "/ar/account");
});
