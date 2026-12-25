import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import type { ReactNode } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import en from "../../../../packages/i18n/src/messages/en.json";
import { askToSignIn, leaveAccount } from "@/lib/auth/leaveAccount";
import { useProfile } from "@/lib/auth/useProfile";
import { fakeShopApi, refusals } from "@/lib/shop/fakeShopApi";
import { ShopProvider } from "@/lib/shop/ShopProvider";
import { AccountFrame } from "./AccountFrame";

vi.mock("@/lib/auth/leaveAccount", () => ({ leaveAccount: vi.fn(), askToSignIn: vi.fn() }));
const { pathname } = vi.hoisted(() => ({ pathname: vi.fn(() => "/en/account") }));
vi.mock("next/navigation", () => ({ usePathname: pathname }));

beforeEach(() => {
  vi.clearAllMocks();
  // A browser completes the address of a call by itself, Node does not.
  vi.stubGlobal(
    "Request",
    class extends Request {
      constructor(input: RequestInfo | URL, init?: RequestInit) {
        super(input instanceof Request ? input : new URL(input, window.location.href), init);
      }
    },
  );
});
afterEach(() => vi.unstubAllGlobals());

const open = (page: ReactNode = <p>Her page</p>) =>
  render(
    <NextIntlClientProvider locale="en" messages={en} timeZone="UTC">
      <ShopProvider>
        <AccountFrame locale="en">{page}</AccountFrame>
      </ShopProvider>
    </NextIntlClientProvider>,
  );
const logOut = () => userEvent.click(screen.getByRole("button", { name: "Log out" }));

it("shows where she is among the pages of her account", () => {
  fakeShopApi({ isCustomer: true });
  open();
  expect(screen.getByRole("navigation", { name: "My account" })).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Profile" })).toHaveAttribute("aria-current", "page");
  expect(screen.getByText("Her page")).toBeInTheDocument();
});

it("keeps the orders marked on the page of one order", () => {
  pathname.mockReturnValueOnce("/en/account/orders/DK-261223-0007");
  fakeShopApi({ isCustomer: true });
  open();
  const current = screen.getAllByRole("link").filter((link) => link.hasAttribute("aria-current"));
  expect(current.map((link) => link.textContent)).toEqual(["Orders"]);
});

it("offers every page of her account", () => {
  fakeShopApi({ isCustomer: true });
  open();
  const nav = within(screen.getByRole("navigation", { name: "My account" }));
  expect(
    nav.getAllByRole("link").map((link) => [link.textContent, link.getAttribute("href")]),
  ).toEqual([
    ["Profile", "/en/account"],
    ["Orders", "/en/account/orders"],
    ["My reviews", "/en/account/reviews"],
    ["Favourites", "/en/account/favorites"],
    ["Addresses", "/en/account/addresses"],
  ]);
});

it("logs her out and leaves nothing of hers on the device", async () => {
  const api = fakeShopApi({ isCustomer: true });
  api.answer("POST /auth/logout", null);
  open();
  await logOut();
  await waitFor(() => expect(leaveAccount).toHaveBeenCalledExactlyOnceWith("en"));
});

it("says that she is still signed in when the logout fails", async () => {
  const api = fakeShopApi({ isCustomer: true });
  api.refuse("POST /auth/logout", "offline");
  open();
  await logOut();
  expect(await screen.findByText(/We couldn’t log you out/)).toBeInTheDocument();
  expect(leaveAccount).not.toHaveBeenCalled();
});

it("asks her to sign in once she logged out in another tab", async () => {
  const api = fakeShopApi({ isCustomer: true });
  open();
  await waitFor(() => expect(api.log()).toEqual(["GET /shopper"]));
  expect(askToSignIn).not.toHaveBeenCalled();

  api.answer("GET /shopper", { favorites: [], cart: [], isCustomer: false });
  window.dispatchEvent(new Event("focus"));
  await waitFor(() => expect(askToSignIn).toHaveBeenCalledWith("en"));
});

it("asks her to sign in when a page of her account finds her session over", async () => {
  const api = fakeShopApi({ isCustomer: true });
  api.refuse("GET /me", refusals.sessionEnded);
  api.refuse("POST /auth/refresh", refusals.sessionEnded);
  function Page() {
    useProfile();
    return null;
  }
  open(<Page />);
  await waitFor(() => expect(askToSignIn).toHaveBeenCalledWith("en"));
});
