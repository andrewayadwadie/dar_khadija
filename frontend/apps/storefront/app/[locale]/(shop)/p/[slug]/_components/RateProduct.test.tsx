import type { Locale } from "@dar-khadija/i18n";
import { render, screen } from "@testing-library/react";
import { createTranslator } from "next-intl";
import { beforeEach, expect, it, vi } from "vitest";
import ar from "../../../../../../../../packages/i18n/src/messages/ar.json";
import en from "../../../../../../../../packages/i18n/src/messages/en.json";
import { RateProduct } from "./RateProduct";

vi.mock("next-intl/server", () => ({
  getTranslations: async ({
    locale,
    namespace,
  }: {
    locale: Locale;
    namespace: "storefront.rate";
  }) => createTranslator({ locale, namespace, messages: locale === "en" ? en : ar }),
}));
vi.mock("./RateLauncher", () => ({ RateLauncher: () => <button>Open</button> }));

/** jsdom has none. Nothing here has to come into view. */
class Observer {
  observe() {}
  unobserve() {}
  disconnect() {}
}

beforeEach(() => {
  vi.stubGlobal("IntersectionObserver", Observer);
  vi.stubGlobal("matchMedia", (media: string) => ({
    matches: media.includes("reduced-motion"),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
});

const show = async (average: number, stars: number[], locale: Locale = "ar") =>
  render(
    await RateProduct({
      locale,
      productId: 7,
      rating: { average, stars, count: stars.reduce((sum, each) => sum + each, 0) },
    }),
  );

it.each([
  [0, [0, 0, 0, 0, 0]],
  [5, [0, 0, 0, 0, 2]],
])("shows no figures below three ratings", async (average, stars) => {
  await show(average, stars);
  expect(screen.getByRole("heading", { level: 2, name: "تقييم المنتج" })).toBeVisible();
  expect(screen.getByText("كوني من أوائل من يقيّم هذا المنتج.")).toBeVisible();
  expect(screen.queryByRole("list")).toBeNull();
  expect(screen.getByRole("button")).toBeVisible();
});

it("shows the average and how the ratings are spread", async () => {
  await show(4.36, [1, 0, 2, 0, 11]);
  expect(screen.getByText(/٤٫٤ من ٥ · ١٤ تقييماً/)).toBeVisible();
  expect(screen.getByText("٥ نجوم: ١١ تقييماً")).toBeInTheDocument();
  expect(screen.getByText("٤ نجوم: لا تقييمات")).toBeInTheDocument();
  expect(screen.getByText("٣ نجوم: تقييمان")).toBeInTheDocument();
  expect(screen.getByText("نجمة واحدة: تقييم واحد")).toBeInTheDocument();
  expect(screen.getByRole("button")).toBeVisible();
});

it("says it in English too, and is where #rate leads", async () => {
  await show(5, [0, 0, 0, 0, 3], "en");
  expect(screen.getByText(/5 out of 5 · 3 ratings/)).toBeVisible();
  expect(screen.getByText("1 star: 0 ratings")).toBeInTheDocument();
  expect(screen.getByRole("region", { name: "Ratings" })).toHaveAttribute("id", "rate");
});
