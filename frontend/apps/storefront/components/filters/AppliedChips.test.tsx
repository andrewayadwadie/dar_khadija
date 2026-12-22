import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import { NuqsTestingAdapter, type UrlUpdateEvent } from "nuqs/adapters/testing";
import type { ReactNode } from "react";
import { beforeEach, expect, it, vi } from "vitest";
import ar from "../../../../packages/i18n/src/messages/ar.json";
import { loadListingChoices } from "@/lib/listing-params";
import { AppliedChips } from "./AppliedChips";
import { AppliedFilters } from "./AppliedFilters";
import { FILTER_BUTTON_ID } from "./filter-state";

const getFacets = vi.hoisted(() => vi.fn());
vi.mock("@/lib/api", () => ({ getFacets }));
// A server component, which a browser render cannot wait for.
vi.mock("./FilterMessages", () => ({
  FilterMessages: ({ children }: { children: ReactNode }) => (
    <NextIntlClientProvider locale="ar" messages={ar} timeZone="Africa/Cairo">
      {children}
    </NextIntlClientProvider>
  ),
}));
vi.mock("next-intl/server", async () => {
  const { createTranslator } = await import("next-intl");
  const messages = (await import("../../../../packages/i18n/src/messages/ar.json")).default;
  return {
    getTranslations: async ({ namespace }: { namespace: "storefront.filters" }) =>
      createTranslator({ locale: "ar", messages, namespace }),
  };
});

let updates: UrlUpdateEvent[];
beforeEach(() => {
  updates = [];
  getFacets.mockReset();
});

const search = {
  sort: "newest",
  onSale: "true",
  colors: "black,gone",
  sizes: "M",
  minPrice: "500",
  maxPrice: "1500",
  minRating: "4",
  bestSeller: "true",
};

it("names each of the drawer's filters, but not the quick chips", async () => {
  getFacets.mockResolvedValue({ colors: [{ slug: "black", name: "أسود" }] });
  const drawn = await AppliedFilters({
    locale: "ar",
    choices: loadListingChoices(search),
    query: { category: "dresses" },
  });
  render(<NuqsTestingAdapter searchParams={search}>{drawn}</NuqsTestingAdapter>);
  const chips = within(screen.getByRole("list", { name: "الاختيارات الحالية" }));
  const names = chips.getAllByRole("listitem").map((item) => item.textContent);
  expect(names[0]).toMatch(/^من .*٥٠٠.* إلى .*١٬٥٠٠/);
  // A colour that the shop no longer has can still be taken off.
  expect(names.slice(1)).toEqual(["M", "أسود", "gone", "٤ نجوم وأكثر", "الأكثر مبيعاً"]);
});

it("reads no names when there is nothing to name", async () => {
  const drawn = await AppliedFilters({
    locale: "ar",
    choices: loadListingChoices({ onSale: "true", q: "عباية" }),
    query: { q: "عباية" },
  });
  render(<NuqsTestingAdapter searchParams={{ onSale: "true" }}>{drawn}</NuqsTestingAdapter>);
  expect(screen.queryByRole("list")).toBeNull();
  expect(screen.queryByRole("button")).toBeNull();
  expect(getFacets).not.toHaveBeenCalled();
});

function show() {
  render(
    <NextIntlClientProvider locale="ar" messages={ar} timeZone="Africa/Cairo">
      <NuqsTestingAdapter
        searchParams={{ ...search, page: "3" }}
        onUrlUpdate={(event) => updates.push(event)}
      >
        <button id={FILTER_BUTTON_ID}>تصفية</button>
        <AppliedChips
          items={[
            { filter: "price", label: "من ٥٠٠ إلى ١٥٠٠" },
            { filter: "colors", value: "black", label: "أسود" },
            { filter: "colors", value: "gone", label: "gone" },
          ]}
        />
      </NuqsTestingAdapter>
    </NextIntlClientProvider>,
  );
}

it("takes off one value and keeps the rest, from page 1", async () => {
  show();
  await userEvent.click(screen.getByRole("button", { name: "إزالة أسود" }));
  await waitFor(() => expect(updates).toHaveLength(1));
  expect(Object.fromEntries(updates[0]?.searchParams ?? [])).toEqual({ ...search, colors: "gone" });
  expect(updates[0]?.options.history).toBe("push");
  // The button she pressed is on its way out.
  expect(screen.getByRole("button", { name: "تصفية" })).toHaveFocus();
});

it("lets a chip go at the press and keeps a place for one the server has not named yet", async () => {
  const chosen = { colors: "black,navy" };
  render(
    <NextIntlClientProvider locale="ar" messages={ar} timeZone="Africa/Cairo">
      <NuqsTestingAdapter searchParams={chosen} hasMemory>
        <button id={FILTER_BUTTON_ID}>تصفية</button>
        <AppliedChips items={[{ filter: "colors", value: "black", label: "أسود" }]} />
      </NuqsTestingAdapter>
    </NextIntlClientProvider>,
  );
  const places = () => document.querySelectorAll(".h-9.w-24");
  expect(places()).toHaveLength(1);
  await userEvent.click(screen.getByRole("button", { name: "إزالة أسود" }));
  await waitFor(() => expect(screen.queryByRole("list")).toBeNull());
  expect(places()).toHaveLength(1);
  await userEvent.click(screen.getByRole("button", { name: "مسح الكل" }));
  await waitFor(() => expect(places()).toHaveLength(0));
  expect(screen.queryByRole("button", { name: "مسح الكل" })).toBeNull();
});

it("takes off both ends of the price together", async () => {
  show();
  await userEvent.click(screen.getByRole("button", { name: "إزالة من ٥٠٠ إلى ١٥٠٠" }));
  await waitFor(() => expect(updates).toHaveLength(1));
  expect(updates[0]?.searchParams.has("minPrice")).toBe(false);
  expect(updates[0]?.searchParams.has("maxPrice")).toBe(false);
  expect(updates[0]?.searchParams.get("sizes")).toBe("M");
});

it("clears every filter and keeps the order", async () => {
  show();
  await userEvent.click(screen.getByRole("button", { name: "مسح الكل" }));
  await waitFor(() => expect(updates).toHaveLength(1));
  expect(updates[0]?.searchParams.toString()).toBe("sort=newest");
});
