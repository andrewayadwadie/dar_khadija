import { LocaleProvider } from "@dar-khadija/ui";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createEvent, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import { usePathname } from "next/navigation";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import en from "../../../../packages/i18n/src/messages/en.json";
import { fakeShopApi } from "@/lib/shop/fakeShopApi";
import { ShopProvider } from "@/lib/shop/ShopProvider";
import { ShopHeader } from "../ShopHeader";

vi.mock("next/navigation", async (original) => ({
  ...(await original<typeof import("next/navigation")>()),
  usePathname: vi.fn(),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), prefetch: vi.fn() }),
}));

// jsdom has no Web Animations, which the header's count runs on.
vi.mock("@dar-khadija/motion", async (original) => ({
  ...(await original<typeof import("@dar-khadija/motion")>()),
  animate: () => ({ stop() {} }),
}));

let api: ReturnType<typeof fakeShopApi>;

function show(path = "/en") {
  vi.mocked(usePathname).mockReturnValue(path);
  render(
    <NextIntlClientProvider messages={en} locale="en" timeZone="Africa/Cairo">
      <LocaleProvider locale="en">
        <QueryClientProvider client={new QueryClient()}>
          <ShopProvider>
            <ShopHeader
              locale="en"
              homeHref="/en"
              searchHref="/en/search"
              accountHref="/en/account"
              signInLabel="Sign in"
              wishHref="/en/favorites"
              cartHref="/en/cart"
            />
          </ShopProvider>
        </QueryClientProvider>
      </LocaleProvider>
    </NextIntlClientProvider>,
  );
}

const icon = () => screen.getByRole("link", { name: /^Bag/ });
const drawer = () => screen.queryByRole("dialog", { name: "Your bag" });

/** Clicks without following the link, which jsdom cannot; true when the page kept the click for itself. */
function click(init: MouseEventInit = {}) {
  const event = createEvent.click(icon(), { button: 0, ...init });
  let kept = false;
  const watch = (seen: Event) => {
    kept = seen.defaultPrevented;
    seen.preventDefault();
  };
  window.addEventListener("click", watch, { once: true });
  fireEvent(icon(), event);
  return kept;
}

beforeEach(() => {
  // jsdom knows the element but not how to open it.
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
  api = fakeShopApi({ cart: { 1: 2 } });
  vi.stubGlobal("matchMedia", (media: string) => ({
    matches: media.includes("reduced-motion"),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it("opens the drawer on a plain click, reads the bag and leads to its page", async () => {
  show();
  expect(icon()).toHaveAttribute("href", "/en/cart");
  expect(drawer()).toBeNull();
  expect(api.log()).not.toContain("GET /cart");
  expect(click()).toBe(true);
  await waitFor(() => expect(drawer()).toBeInTheDocument());
  const open = within(drawer() as HTMLElement);
  expect(await open.findByRole("heading", { name: "Piece 1" })).toBeVisible();
  expect(open.getByRole("link", { name: "View bag" })).toHaveAttribute("href", "/en/cart");
});

it("leads to the checkout first: its one primary button", async () => {
  show();
  click();
  const checkout = await screen.findByRole("link", { name: "Checkout" });
  expect(checkout).toHaveAttribute("href", "/en/checkout");
  const primary = within(drawer() as HTMLElement)
    .getAllByRole("link")
    .filter((link) => link.classList.contains("bg-primary"));
  expect(primary).toEqual([checkout]);
});

it("stays open when the checkout still waits for a changed quantity", async () => {
  show();
  click();
  await screen.findByRole("heading", { name: "Piece 1" });
  const release = api.hold("PATCH /cart/items/1");
  await userEvent.click(screen.getByRole("button", { name: "Increase" }));
  await userEvent.click(screen.getByRole("link", { name: "Checkout" }));
  expect(drawer()).toBeInTheDocument();
  release();
});

it("reads the bag again each time it opens", async () => {
  show();
  click();
  await screen.findByRole("heading", { name: "Piece 1" });
  await userEvent.click(screen.getByRole("button", { name: "Close" }));
  await waitFor(() => expect(drawer()).toBeNull());
  api.saved.cart.set(2, 1);
  const release = api.hold("GET /cart");
  click();
  await waitFor(() => expect(drawer()).toBeInTheDocument());
  // Not the bag of last time, whose prices may be old.
  expect(screen.queryByRole("heading", { name: "Piece 1" })).toBeNull();
  release();
  expect(await screen.findByRole("heading", { name: "Piece 2" })).toBeVisible();
});

it.each([{ metaKey: true }, { ctrlKey: true }, { shiftKey: true }, { altKey: true }])(
  "leaves a click with %o to the browser",
  (init) => {
    show();
    click(init);
    expect(drawer()).toBeNull();
    expect(api.log()).not.toContain("GET /cart");
  },
);

it("stays a link on the bag's own page", async () => {
  show("/en/cart");
  click();
  await new Promise((resolve) => setTimeout(resolve, 50));
  expect(drawer()).toBeNull();
});
