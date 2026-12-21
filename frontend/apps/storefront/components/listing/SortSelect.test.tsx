import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import { NuqsTestingAdapter, type UrlUpdateEvent } from "nuqs/adapters/testing";
import { beforeEach, describe, expect, it } from "vitest";
import ar from "../../../../packages/i18n/src/messages/ar.json";
import en from "../../../../packages/i18n/src/messages/en.json";
import { SortSelect } from "./SortSelect";

let updates: UrlUpdateEvent[];

beforeEach(() => {
  updates = [];
});

/** The address change the last action made. */
function lastUpdate() {
  const update = updates.at(-1);
  if (!update) throw new Error("The address did not change.");
  return update;
}

function show(search = "", locale: "ar" | "en" = "ar") {
  return render(
    <NextIntlClientProvider locale={locale} messages={locale === "ar" ? ar : en}>
      <NuqsTestingAdapter searchParams={search} onUrlUpdate={(event) => updates.push(event)}>
        <SortSelect />
      </NuqsTestingAdapter>
    </NextIntlClientProvider>,
  );
}

describe("SortSelect", () => {
  it("offers the six sorts in Arabic, recommended first", () => {
    show();
    const select = screen.getByRole("combobox", { name: "ترتيب حسب" });
    expect(select).toHaveValue("recommended");
    expect([...(select as HTMLSelectElement).options].map((option) => option.text)).toEqual([
      "المقترح",
      "الأحدث",
      "السعر: من الأقل للأعلى",
      "السعر: من الأعلى للأقل",
      "الأكثر مبيعاً",
      "الأعلى تقييماً",
    ]);
  });

  it("offers the six sorts in English", () => {
    show("", "en");
    const select = screen.getByRole("combobox", { name: "Sort by" });
    expect([...(select as HTMLSelectElement).options].map((option) => option.text)).toEqual([
      "Recommended",
      "Newest",
      "Price: low to high",
      "Price: high to low",
      "Best selling",
      "Top rated",
    ]);
  });

  it("shows the sort in the address", () => {
    show("?sort=price_desc");
    expect(screen.getByRole("combobox")).toHaveValue("price_desc");
  });

  it("treats an unknown sort as recommended", () => {
    show("?sort=cheapest");
    expect(screen.getByRole("combobox")).toHaveValue("recommended");
  });

  it("writes the sort by push, keeps the chips and goes back to page 1", async () => {
    show("?onSale=true&page=3");
    await userEvent.selectOptions(screen.getByRole("combobox"), "price_asc");
    const update = lastUpdate();
    expect(update.searchParams.get("sort")).toBe("price_asc");
    expect(update.searchParams.get("onSale")).toBe("true");
    expect(update.searchParams.has("page")).toBe(false);
    expect(update.options.history).toBe("push");
    expect(update.options.shallow).toBe(false);
  });

  it("leaves no parameter for the default sort", async () => {
    show("?sort=newest&page=2");
    await userEvent.selectOptions(screen.getByRole("combobox"), "recommended");
    const update = lastUpdate();
    expect(update.searchParams.has("sort")).toBe(false);
    expect(update.searchParams.has("page")).toBe(false);
  });
});
