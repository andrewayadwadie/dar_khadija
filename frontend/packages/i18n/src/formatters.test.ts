import { describe, expect, it } from "vitest";
import { splitLatin } from "./bidi";
import {
  cairoDay,
  formatCountdown,
  formatDate,
  formatMoney,
  formatNumber,
  formatPhone,
  formatFullDate,
  formatMonth,
  formatShortDate,
  formatTime,
} from "./formatters";

describe("formatMoney", () => {
  it.each([
    [1295, "ar", "١٬٢٩٥ ج.م"],
    [1295, "en", "1,295 EGP"],
    [99.5, "ar", "٩٩٫٥٠ ج.م"],
    [99.5, "en", "99.50 EGP"],
    [0, "ar", "٠ ج.م"],
  ] as const)("%s in %s is %s", (amount, locale, expected) => {
    expect(formatMoney(amount, locale)).toBe(expected);
  });
});

describe("formatNumber", () => {
  it("uses each language's digits", () => {
    expect(formatNumber(12345.5, "ar")).toBe("١٢٬٣٤٥٫٥");
    expect(formatNumber(12345.5, "en")).toBe("12,345.5");
  });

  it("accepts Intl options", () => {
    expect(formatNumber(0.2, "en", { style: "percent" })).toBe("20%");
  });
});

describe("formatDate", () => {
  it("writes the month in words", () => {
    const date = new Date("2026-12-15T10:00:00Z");
    expect(formatDate(date, "ar")).toBe("١٥ ديسمبر ٢٠٢٦");
    expect(formatDate(date, "en")).toBe("15 December 2026");
  });

  it("uses Cairo time wherever it runs", () => {
    // 23:30 UTC on the 14th is already the 15th in Cairo.
    expect(formatDate("2026-12-14T23:30:00Z", "en")).toBe("15 December 2026");
  });
});

describe("formatPhone", () => {
  it("groups Egyptian mobile numbers, with Latin digits in both languages", () => {
    expect(formatPhone("+201012345678")).toBe("+20 10 1234 5678");
  });

  it("groups Cairo's landlines", () => {
    expect(formatPhone("+20233456789")).toBe("+20 2 3345 6789");
  });

  it("leaves other numbers as they are", () => {
    expect(formatPhone("+442071838750")).toBe("+442071838750");
  });
});

describe("splitLatin", () => {
  const latin = (text: string) =>
    splitLatin(text)
      .filter((part) => part.latin)
      .map((part) => part.text);

  it.each([
    ["تسوّقي من Dar Khadija الآن", ["Dar Khadija"]],
    ["رقم الطلب DK-2026-00125.", ["DK-2026-00125"]],
    ["كود WELCOME10 لأول طلب", ["WELCOME10"]],
    ["مقاس 38 متوفر", ["38"]],
    ["كلمينا على +20 10 1234 5678", ["+20 10 1234 5678"]],
    ["راسلينا: hello@darkhadija.com", ["hello@darkhadija.com"]],
    ["خصم ٢٠٪ على الفساتين", []],
    ["", []],
  ])("finds the Latin parts of %s", (text, expected) => {
    expect(latin(text)).toEqual(expected);
  });

  it("never loses or reorders text", () => {
    const text = "فستان (Midi) مقاس M، كود DK-DR-0112!";
    expect(
      splitLatin(text)
        .map((part) => part.text)
        .join(""),
    ).toBe(text);
  });
});

describe("formatShortDate", () => {
  const now = new Date("2026-12-16T10:00:00Z");

  it("leaves out the current year only", () => {
    expect(formatShortDate("2026-12-14T10:00:00Z", "ar", now)).toBe("١٤ ديسمبر");
    expect(formatShortDate("2025-12-14T10:00:00Z", "en", now)).toBe("14 December 2025");
  });

  it("takes the year from Cairo, where the new one starts earlier", () => {
    expect(formatShortDate("2025-12-31T23:30:00Z", "en", now)).toBe("1 January");
  });
});

it("formatFullDate names the day of the week in Cairo", () => {
  expect(formatFullDate("2026-12-25T22:30:00Z", "ar")).toBe("السبت، ٢٦ ديسمبر ٢٠٢٦");
  expect(formatFullDate("2026-12-25T22:30:00Z", "en")).toBe("Saturday, 26 December 2026");
});

it("formatMonth leaves out the current year only", () => {
  const now = new Date("2026-12-16T10:00:00Z");
  expect(formatMonth("2026-11-01", "ar", now)).toBe("نوفمبر");
  expect(formatMonth("2025-12-16", "ar", now)).toBe("ديسمبر ٢٠٢٥");
  expect(formatMonth("2025-12-31T23:30:00Z", "en", now)).toBe("January");
});

it("formatTime uses 12 hours and Cairo time", () => {
  expect(formatTime("2026-12-14T19:15:00Z", "ar")).toBe("٩:١٥ م");
  expect(formatTime("2026-12-14T19:15:00Z", "en")).toBe("9:15 pm");
});

it("cairoDay is the day that the API and date inputs use", () => {
  expect(cairoDay("2026-12-14T23:30:00Z")).toBe("2026-12-15");
});

it("formatCountdown always has two digits on both sides", () => {
  expect(formatCountdown(892, "ar")).toBe("١٤:٥٢");
  expect(formatCountdown(65, "en")).toBe("01:05");
  expect(formatCountdown(0, "en")).toBe("00:00");
});
