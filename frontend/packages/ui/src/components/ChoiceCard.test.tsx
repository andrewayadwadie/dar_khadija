import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { expect, it, vi } from "vitest";
import { LocaleProvider } from "../locale/LocaleProvider";
import { ChoiceCard } from "./ChoiceCard";

const names = { home: "Home", old: "Old flat", work: "Work" };

/** Three addresses, of which the shop does not deliver to the second. */
function Addresses({ locale = "en", start = "" }: { locale?: "ar" | "en"; start?: string }) {
  const [chosen, setChosen] = useState(start);
  return (
    <LocaleProvider locale={locale}>
      <div role="radiogroup" aria-label="Address">
        {Object.entries(names).map(([value, label]) => (
          <ChoiceCard
            key={value}
            name="address"
            value={value}
            checked={chosen === value}
            onChoose={() => setChosen(value)}
            label={label}
            offBecause={value === "old" ? "We don’t deliver there" : undefined}
          >
            12 Tahrir Street
          </ChoiceCard>
        ))}
      </div>
    </LocaleProvider>
  );
}
const card = (name: string) => screen.getByRole("radio", { name });

it("is a radio button named by its title and described by the rest", async () => {
  render(<Addresses />);
  for (const radio of screen.getAllByRole("radio")) expect(radio).not.toBeChecked();
  expect(card(names.home)).toHaveAccessibleDescription("12 Tahrir Street");
  await userEvent.click(card(names.home));
  expect(card(names.home)).toBeChecked();
  await userEvent.click(card(names.work));
  expect(card(names.work)).toBeChecked();
  expect(card(names.home)).not.toBeChecked();
});

it("is chosen by a press anywhere on the card", async () => {
  render(<Addresses />);
  await userEvent.click(screen.getAllByText("12 Tahrir Street")[2] as HTMLElement);
  expect(card(names.work)).toBeChecked();
});

it("stays in place when it cannot be chosen, and says why", async () => {
  render(<Addresses />);
  expect(card(names.old)).toBeDisabled();
  expect(card(names.old)).toHaveAccessibleDescription("12 Tahrir Street We don’t deliver there");
  await userEvent.click(screen.getByText("We don’t deliver there"));
  expect(card(names.old)).not.toBeChecked();
});

it.each([
  ["ar", "{ArrowLeft}", "{ArrowRight}"],
  ["en", "{ArrowRight}", "{ArrowLeft}"],
  ["ar", "{ArrowDown}", "{ArrowUp}"],
] as const)(
  "moves the way the arrows point in %s, past one that is off: %s",
  async (locale, forward, back) => {
    render(<Addresses locale={locale} start="home" />);
    await userEvent.tab();
    expect(card(names.home)).toHaveFocus();
    await userEvent.keyboard(forward);
    expect(card(names.work)).toHaveFocus();
    expect(card(names.work)).toBeChecked();
    await userEvent.keyboard(back);
    expect(card(names.home)).toHaveFocus();
    expect(card(names.home)).toBeChecked();
    // From the first one it goes round to the last.
    await userEvent.keyboard(back);
    expect(card(names.work)).toBeChecked();
  },
);

it("tells once about a choice, and nothing when it is chosen already", async () => {
  const onChoose = vi.fn();
  render(<ChoiceCard name="x" value="1" checked onChoose={onChoose} label="One" />);
  await userEvent.click(screen.getByRole("radio", { name: "One" }));
  expect(onChoose).not.toHaveBeenCalled();
});
