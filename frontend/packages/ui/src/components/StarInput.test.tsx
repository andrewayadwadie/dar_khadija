import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createRef, useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { LocaleProvider } from "../locale/LocaleProvider";
import { StarInput, type StarInputProps } from "./StarInput";

const names = {
  ar: ["نجمة واحدة", "نجمتان", "٣ نجوم", "٤ نجوم", "٥ نجوم"],
  en: ["1 star", "2 stars", "3 stars", "4 stars", "5 stars"],
} as const;
const label = { ar: "تقييمكِ", en: "Your rating" };

function show(locale: "ar" | "en", start = 0, props: Partial<StarInputProps> = {}) {
  const onChange = vi.fn();
  function Sample() {
    const [stars, setStars] = useState(start);
    return (
      <LocaleProvider locale={locale}>
        <StarInput
          label={label[locale]}
          names={names[locale]}
          value={stars}
          onChange={(next) => {
            onChange(next);
            setStars(next);
          }}
          {...props}
        />
      </LocaleProvider>
    );
  }
  render(<Sample />);
  return onChange;
}

const star = (name: string) => screen.getByRole("radio", { name });
/** How many stars look chosen. */
const filled = () => document.querySelectorAll("[data-star=on]").length;

describe("StarInput", () => {
  it.each(["ar", "en"] as const)("is one group of five named stars in %s", (locale) => {
    show(locale);
    expect(screen.getByRole("radiogroup", { name: label[locale] })).toBeInTheDocument();
    const stars = screen.getAllByRole("radio");
    expect(stars).toHaveLength(5);
    stars.forEach((each, index) => {
      expect(each).toHaveAccessibleName(names[locale][index]);
      expect(each).not.toBeChecked();
    });
    expect(filled()).toBe(0);
  });

  it("fills every star up to the chosen one, and writes the number beside them", async () => {
    const onChange = show("ar");
    await userEvent.click(star("٤ نجوم"));
    expect(onChange).toHaveBeenCalledExactlyOnceWith(4);
    expect(star("٤ نجوم")).toBeChecked();
    expect(filled()).toBe(4);
    // Once as the radio's name and once to read, which a screen reader does not repeat.
    const written = screen.getAllByText("٤ نجوم").find((text) => !text.closest("label"));
    expect(written).toBeVisible();
    expect(written).toHaveAttribute("aria-hidden", "true");
  });

  it.each([
    ["ar", "{ArrowLeft}", 4],
    ["ar", "{ArrowRight}", 2],
    ["en", "{ArrowRight}", 4],
    ["en", "{ArrowLeft}", 2],
    ["ar", "{ArrowUp}", 2],
    ["ar", "{ArrowDown}", 4],
  ] as const)("moves the way the arrow points: %s %s", async (locale, key, next) => {
    const onChange = show(locale, 3);
    await userEvent.tab();
    expect(star(names[locale][2])).toHaveFocus();
    await userEvent.keyboard(key);
    expect(onChange).toHaveBeenCalledExactlyOnceWith(next);
    expect(star(names[locale][next - 1] ?? "")).toHaveFocus();
  });

  it("is chosen with the keyboard alone", async () => {
    show("en");
    await userEvent.tab();
    await userEvent.keyboard(" ");
    expect(star("1 star")).toBeChecked();
    await userEvent.keyboard("{ArrowLeft}");
    expect(star("5 stars")).toBeChecked();
    await userEvent.tab();
    expect(document.body).toHaveFocus();
  });

  it("fills up to the pointer, and goes back to her choice when it leaves", () => {
    const onChange = show("en", 2);
    const hover = (type: "pointerEnter" | "pointerLeave", pointerType: string) => {
      const target = star("4 stars").closest("label");
      if (target) fireEvent[type](target, { pointerType });
    };
    hover("pointerEnter", "mouse");
    expect(filled()).toBe(4);
    hover("pointerLeave", "mouse");
    expect(filled()).toBe(2);
    // A finger that scrolls over them chooses nothing and leaves nothing behind.
    hover("pointerEnter", "touch");
    expect(filled()).toBe(2);
    expect(onChange).not.toHaveBeenCalled();
  });

  it("says what is wrong under it, and can take the focus", () => {
    const ref = createRef<HTMLInputElement>();
    show("ar", 0, { error: "اختاري عدد النجوم أولاً.", ref });
    const group = screen.getByRole("radiogroup");
    expect(group).toHaveAccessibleDescription("اختاري عدد النجوم أولاً.");
    expect(group).toBeInvalid();
    ref.current?.focus();
    expect(star("نجمة واحدة")).toHaveFocus();
  });
});
