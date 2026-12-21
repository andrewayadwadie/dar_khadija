import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import { expect, it } from "vitest";
import ar from "../../../../packages/i18n/src/messages/ar.json";
import { ShopProvider } from "@/lib/shop/ShopProvider";
import { FavoriteButton } from "./FavoriteButton";

it("names the product and optimistically toggles the pressed state", async () => {
  localStorage.clear();
  render(
    <NextIntlClientProvider messages={ar} locale="ar" timeZone="Africa/Cairo">
      <ShopProvider>
        <FavoriteButton productId={12} name="فستان ميدي" />
      </ShopProvider>
    </NextIntlClientProvider>,
  );
  const heart = screen.getByRole("button", { name: /فستان ميدي/ });
  expect(heart).toHaveAttribute("aria-pressed", "false");
  await userEvent.click(heart);
  expect(heart).toHaveAttribute("aria-pressed", "true");
  await userEvent.click(heart);
  expect(heart).toHaveAttribute("aria-pressed", "false");
});
