import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import { expect, it } from "vitest";
import ar from "../../../packages/i18n/src/messages/ar.json";
import en from "../../../packages/i18n/src/messages/en.json";
import { BilingualFields } from "./BilingualFields";

const { bilingual } = ar.dashboard;

function show(missing: { ar: string[]; en: string[] }, locale: "ar" | "en" = "ar") {
  return render(
    <NextIntlClientProvider locale={locale} messages={locale === "ar" ? ar : en}>
      <div dir={locale === "ar" ? "rtl" : "ltr"}>
        <BilingualFields label="البيانات الأساسية" missing={missing}>
          {(language, text) => <input aria-label={`الاسم ${language}`} {...text} />}
        </BilingualFields>
      </div>
    </NextIntlClientProvider>,
  );
}

const tab = (name: RegExp) => screen.getByRole("tab", { name });

it("opens on Arabic and shows the fields of that language", () => {
  show({ ar: [], en: [] });

  expect(screen.getByRole("tablist", { name: "البيانات الأساسية" })).toBeVisible();
  expect(tab(/العربية/)).toHaveAttribute("aria-selected", "true");
  expect(tab(/English/)).toHaveAttribute("aria-selected", "false");
  expect(screen.getByLabelText("الاسم ar")).toBeVisible();
  expect(screen.queryByLabelText("الاسم en")).not.toBeInTheDocument();
});

it("writes each language in its own direction", async () => {
  show({ ar: [], en: [] });

  expect(screen.getByRole("tabpanel")).toHaveAccessibleName(/العربية/);
  expect(screen.getByLabelText("الاسم ar")).toHaveAttribute("lang", "ar");
  expect(screen.getByLabelText("الاسم ar")).toHaveAttribute("dir", "rtl");

  await userEvent.click(tab(/English/));

  expect(screen.getByRole("tabpanel")).toHaveAccessibleName(/English/);
  expect(screen.getByLabelText("الاسم en")).toHaveAttribute("lang", "en");
  expect(screen.getByLabelText("الاسم en")).toHaveAttribute("dir", "ltr");
});

it("moves between the tabs with the arrow keys, Home and End, as the page reads", async () => {
  show({ ar: [], en: [] });

  await userEvent.tab();
  expect(tab(/العربية/)).toHaveFocus();
  // Right to left: the next tab is to the left.
  await userEvent.keyboard("{ArrowLeft}");
  expect(tab(/English/)).toHaveFocus();
  expect(tab(/English/)).toHaveAttribute("aria-selected", "true");
  await userEvent.keyboard("{ArrowLeft}");
  expect(tab(/العربية/)).toHaveFocus();
  await userEvent.keyboard("{End}");
  expect(tab(/English/)).toHaveFocus();
  await userEvent.keyboard("{Home}");
  expect(tab(/العربية/)).toHaveFocus();
  // Only the chosen tab is a stop for Tab; the next one is the panel's field.
  await userEvent.tab();
  expect(screen.getByLabelText("الاسم ar")).toHaveFocus();
});

it("follows the arrows from left to right in English", async () => {
  show({ ar: [], en: [] }, "en");

  await userEvent.tab();
  await userEvent.keyboard("{ArrowRight}");
  expect(tab(/English/)).toHaveFocus();
});

it("marks a language with an empty required field, and says how many", () => {
  show({ ar: [], en: ["nameEn", "descriptionEn", "shortDescriptionEn"] });

  expect(tab(/العربية/)).toHaveAccessibleName(`العربية ${bilingual.complete}`);
  expect(tab(/English/)).toHaveAccessibleName("English ينقصها ٣ حقول");
  expect(tab(/English/).querySelector("[data-dot]")).toHaveAttribute("data-dot", "missing");
  expect(tab(/العربية/).querySelector("[data-dot]")).toHaveAttribute("data-dot", "complete");
});

it("names one missing field in the singular", () => {
  show({ ar: ["nameAr"], en: [] });

  expect(tab(/العربية/)).toHaveAccessibleName("العربية ينقصها حقل واحد");
});
