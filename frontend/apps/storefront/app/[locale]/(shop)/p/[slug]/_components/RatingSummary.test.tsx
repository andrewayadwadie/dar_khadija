import type { Locale } from "@dar-khadija/i18n";
import { render, screen } from "@testing-library/react";
import { createTranslator } from "next-intl";
import { expect, it, vi } from "vitest";
import ar from "../../../../../../../../packages/i18n/src/messages/ar.json";
import en from "../../../../../../../../packages/i18n/src/messages/en.json";
import { RatingSummary } from "./RatingSummary";

// Supply the message catalogs without the Next.js request runtime.
vi.mock("next-intl/server", () => ({
  getTranslations: async ({
    locale,
    namespace,
  }: {
    locale: Locale;
    namespace: "storefront.product.rating";
  }) => createTranslator({ locale, namespace, messages: locale === "en" ? en : ar }),
}));

async function renderSummary(count: number, locale: Locale = "ar") {
  return render(
    await RatingSummary({ locale, rating: { average: 4.3, count, stars: [0, 0, 0, 0, count] } }),
  );
}

it.each([0, 1, 2])("renders no rating row for %i ratings", async (count) => {
  const { container } = await renderSummary(count);
  expect(container).toBeEmptyDOMElement();
});

it.each([
  [3, "(٣ تقييمات)"],
  [11, "(١١ تقييمًا)"],
  [100, "(١٠٠ تقييم)"],
])("shows the Arabic rating count for %i ratings", async (count, label) => {
  await renderSummary(count);
  expect(screen.getByRole("img", { name: "٤٫٣ من ٥" })).toBeVisible();
  expect(screen.getByText(label)).toBeVisible();
});

it("shows the English count and accessible star rating", async () => {
  await renderSummary(1_234, "en");
  expect(screen.getByRole("img", { name: "4.3 out of 5" })).toBeVisible();
  expect(screen.getByText("(1,234 ratings)")).toBeVisible();
});
