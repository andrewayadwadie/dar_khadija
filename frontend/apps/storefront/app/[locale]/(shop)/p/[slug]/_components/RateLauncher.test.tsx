import { LocaleProvider } from "@dar-khadija/ui";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import ar from "../../../../../../../../packages/i18n/src/messages/ar.json";
import en from "../../../../../../../../packages/i18n/src/messages/en.json";
import { fakeReview, fakeShopApi, refusals } from "@/lib/shop/fakeShopApi";
import { ShopProvider, useCartCount } from "@/lib/shop/ShopProvider";
import { RateLauncher } from "./RateLauncher";

const READ = "GET /products/7/my-review";

beforeEach(() => {
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
  vi.stubGlobal("matchMedia", (media: string) => ({
    matches: media.includes("reduced-motion"),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
});
afterEach(() => {
  vi.doUnmock("./RatingForm");
  vi.unstubAllGlobals();
  window.history.replaceState(null, "", "/");
});

/** The header listens to her lists, so they are read as soon as the page opens. */
function Header() {
  return <span>{useCartCount()}</span>;
}

function show(locale: "ar" | "en" = "en") {
  render(
    <NextIntlClientProvider messages={{ ar, en }[locale]} locale={locale} timeZone="Africa/Cairo">
      <LocaleProvider locale={locale}>
        <ShopProvider>
          <Header />
          <RateLauncher locale={locale} productId={7} />
        </ShopProvider>
      </LocaleProvider>
    </NextIntlClientProvider>,
  );
}

const opener = () => screen.getByRole("button", { name: "Rate this product" });
const stars = () => screen.findByRole("radiogroup", { name: "Your rating" });

it("asks nothing about her until she opens it", async () => {
  const api = fakeShopApi();
  show();
  expect(opener()).not.toHaveClass("bg-primary");
  await new Promise((resolve) => setTimeout(resolve, 30));
  expect(api.log()).not.toContain(READ);
});

it("keeps the place while it loads, then opens the form and moves the focus into it", async () => {
  const api = fakeShopApi();
  const release = api.hold(READ);
  show();
  await userEvent.click(opener());
  expect(screen.getByText("Opening the rating form")).toHaveAttribute("role", "status");
  expect(screen.queryByRole("button")).toBeNull();
  release();
  await stars();
  expect(screen.getByRole("radio", { name: "1 star" })).toHaveFocus();
  expect(screen.queryByText("Opening the rating form")).toBeNull();
});

it("opens by itself for an address that ends in #rate", async () => {
  const api = fakeShopApi({ review: fakeReview() });
  window.history.replaceState(null, "", "/en/p/dress#rate");
  show();
  expect(await screen.findByRole("img", { name: "4 out of 5" })).toBeVisible();
  expect(api.log().filter((call) => call === READ)).toHaveLength(1);
});

it("stays closed for any other address", async () => {
  fakeShopApi();
  window.history.replaceState(null, "", "/en/p/dress#similar-products");
  show();
  await new Promise((resolve) => setTimeout(resolve, 30));
  expect(opener()).toBeVisible();
});

it.each(["offline", refusals.down] as const)(
  "offers another try when her review cannot be read: %o",
  async (refusal) => {
    const api = fakeShopApi();
    api.refuse(READ, refusal);
    show();
    await userEvent.click(opener());
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "We couldn’t open the rating form. Check your connection and try again.",
    );
    const again = screen.getByRole("button", { name: "Try again" });
    expect(again).toHaveFocus();
    await userEvent.click(again);
    expect(await stars()).toBeVisible();
    expect(screen.queryByRole("alert")).toBeNull();
  },
);

it("offers another try when the form's code does not arrive", async () => {
  fakeShopApi();
  vi.doMock("./RatingForm", () => {
    throw new Error("Failed to fetch dynamically imported module");
  });
  show("ar");
  await userEvent.click(screen.getByRole("button", { name: "قيّمي المنتج" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("تعذّر فتح التقييم");
  vi.doUnmock("./RatingForm");
  await userEvent.click(screen.getByRole("button", { name: "حاولي مرة أخرى" }));
  expect(await screen.findByRole("radiogroup", { name: "تقييمكِ" })).toBeVisible();
});

it("gives the button and the focus back when she cancels", async () => {
  const api = fakeShopApi();
  show();
  await userEvent.click(opener());
  await stars();
  await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
  await waitFor(() => expect(opener()).toHaveFocus());
  expect(api.log().filter((call) => call.includes("my-review"))).toEqual([READ]);
});

it("says that her review was deleted, and lets her rate again", async () => {
  const api = fakeShopApi({ review: fakeReview() });
  show();
  await userEvent.click(opener());
  await userEvent.click(await screen.findByRole("button", { name: "Delete review" }));
  const dialog = screen.getByRole("dialog", { name: "Delete review" });
  expect(dialog).toHaveTextContent("you can’t bring them back");
  expect(api.saved.review).not.toBeNull();
  await userEvent.click(
    screen.getAllByRole("button", { name: "Delete review" }).at(-1) as HTMLElement,
  );
  await waitFor(() => expect(opener()).toHaveFocus());
  expect(screen.getByText("Your review was deleted")).toHaveAttribute("role", "status");
  expect(api.saved.review).toBeNull();
  await userEvent.click(opener());
  expect(await stars()).toBeVisible();
});

it("waits for its turn behind her other calls", async () => {
  const api = fakeShopApi();
  const release = api.hold("GET /shopper");
  show();
  await userEvent.click(opener());
  await new Promise((resolve) => setTimeout(resolve, 20));
  expect(api.log()).toEqual(["GET /shopper"]);
  release();
  await stars();
  expect(api.log()).toEqual(["GET /shopper", READ]);
});
