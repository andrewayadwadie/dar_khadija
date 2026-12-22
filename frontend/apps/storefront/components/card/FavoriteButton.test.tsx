import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, expect, it, vi } from "vitest";
import ar from "../../../../packages/i18n/src/messages/ar.json";
import { fakeShopApi, refusals } from "@/lib/shop/fakeShopApi";
import { ShopProvider } from "@/lib/shop/ShopProvider";
import { FavoriteButton } from "./FavoriteButton";

// jsdom has no Web Animations, which the heart's spring runs on.
vi.mock("@dar-khadija/motion", async (original) => ({
  ...(await original<typeof import("@dar-khadija/motion")>()),
  animate: () => ({ stop() {} }),
}));

function show() {
  render(
    <NextIntlClientProvider messages={ar} locale="ar" timeZone="Africa/Cairo">
      <ShopProvider>
        <FavoriteButton productId={12} name="فستان ميدي" />
      </ShopProvider>
    </NextIntlClientProvider>,
  );
  return screen.getByRole("button", { name: /فستان ميدي/ });
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it("names the product and toggles the pressed state before the server answers", async () => {
  const api = fakeShopApi();
  const release = api.hold("PUT /favorites/12");
  const heart = show();
  expect(heart).toHaveAttribute("aria-pressed", "false");
  await userEvent.click(heart);
  expect(heart).toHaveAttribute("aria-pressed", "true");
  release();
  await waitFor(() => expect(api.saved.favourites).toEqual([12]));
  await userEvent.click(heart);
  expect(heart).toHaveAttribute("aria-pressed", "false");
  await waitFor(() => expect(api.saved.favourites).toEqual([]));
});

it.each([
  [refusals.favouritesFull, "وصلت مفضلتكِ إلى الحد الأقصى. أزيلي منتجًا لتضيفي غيره"],
  [refusals.gone, "لم يعد هذا المنتج متاحًا"],
  ["offline", "تعذّر حفظ المفضلة. حاولي مرة أخرى"],
] as const)("turns back and says why when it is not saved (%o)", async (refusal, message) => {
  fakeShopApi().refuse("PUT /favorites", refusal);
  const heart = show();
  await userEvent.click(heart);
  expect(await screen.findByText(message)).toBeVisible();
  expect(heart).toHaveAttribute("aria-pressed", "false");
});

it("explains that favourites need cookies and stays as it was", async () => {
  vi.spyOn(navigator, "cookieEnabled", "get").mockReturnValue(false);
  const api = fakeShopApi();
  const heart = show();
  await userEvent.click(heart);
  expect(await screen.findByText(/ملفات تعريف الارتباط/)).toBeVisible();
  expect(heart).toHaveAttribute("aria-pressed", "false");
  expect(api.calls).toEqual([]);
});
