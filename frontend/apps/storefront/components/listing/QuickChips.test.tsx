import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import { NuqsTestingAdapter, type UrlUpdateEvent } from "nuqs/adapters/testing";
import { beforeEach, describe, expect, it } from "vitest";
import ar from "../../../../packages/i18n/src/messages/ar.json";
import en from "../../../../packages/i18n/src/messages/en.json";
import { QuickChips } from "./QuickChips";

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
        <QuickChips />
      </NuqsTestingAdapter>
    </NextIntlClientProvider>,
  );
}

const chips = () => screen.getAllByRole("button");

describe("QuickChips", () => {
  it("shows the three chips as toggle buttons in a named group, in Arabic", () => {
    show();
    expect(screen.getByRole("group", { name: "تصفية سريعة" })).toBeInTheDocument();
    expect(chips().map((chip) => chip.textContent)).toEqual(["متوفر", "تخفيضات", "وصل حديثاً"]);
    for (const chip of chips()) expect(chip).toHaveAttribute("aria-pressed", "false");
  });

  it("names the chips in English", () => {
    show("", "en");
    expect(screen.getByRole("group", { name: "Quick filters" })).toBeInTheDocument();
    expect(chips().map((chip) => chip.textContent)).toEqual(["In stock", "On sale", "New"]);
  });

  it("presses the chips in the address", () => {
    show("?onSale=true&new=true");
    expect(screen.getByRole("button", { name: "تخفيضات" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "وصل حديثاً" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByRole("button", { name: "متوفر" })).toHaveAttribute("aria-pressed", "false");
  });

  it("turns a chip on by push, keeps the sort and goes back to page 1", async () => {
    show("?sort=price_asc&page=4");
    await userEvent.click(screen.getByRole("button", { name: "تخفيضات" }));
    const update = lastUpdate();
    expect(update.searchParams.get("onSale")).toBe("true");
    expect(update.searchParams.get("sort")).toBe("price_asc");
    expect(update.searchParams.has("page")).toBe(false);
    expect(update.options.history).toBe("push");
    expect(update.options.shallow).toBe(false);
  });

  it("writes each chip under its own name", async () => {
    show();
    await userEvent.click(screen.getByRole("button", { name: "متوفر" }));
    expect(lastUpdate().searchParams.get("inStock")).toBe("true");
    await userEvent.click(screen.getByRole("button", { name: "وصل حديثاً" }));
    expect(lastUpdate().searchParams.get("new")).toBe("true");
  });

  it("turns a chip off by leaving its parameter out", async () => {
    show("?inStock=true&page=2");
    await userEvent.click(screen.getByRole("button", { name: "متوفر" }));
    const update = lastUpdate();
    expect(update.searchParams.has("inStock")).toBe(false);
    expect(update.searchParams.has("page")).toBe(false);
  });
});
