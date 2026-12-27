import { cairoDay } from "@dar-khadija/i18n";
import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import { beforeEach, expect, it, vi } from "vitest";
import messages from "../../../packages/i18n/src/messages/ar.json";
import { PeriodPicker } from "./PeriodPicker";

const t = messages.dashboard.period;
const push = vi.hoisted(() => vi.fn());
let address = "";
vi.mock("next/navigation", () => ({
  usePathname: () => "/ar",
  useRouter: () => ({ push }),
  useSearchParams: () => new URLSearchParams(address),
}));

const show = () =>
  render(
    <NextIntlClientProvider locale="ar" messages={messages}>
      <PeriodPicker />
    </NextIntlClientProvider>,
  );
const chip = (choice: keyof typeof t.choices) =>
  screen.getByRole("button", { name: t.choices[choice] });
const pressed = () =>
  screen.getAllByRole("button", { pressed: true }).map((button) => button.textContent);
const day = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
const daysAgo = (days: number) => cairoDay(new Date(Date.now() - days * 24 * 60 * 60 * 1000));

beforeEach(() => {
  address = "";
  push.mockReset();
});

it("starts with today, and puts another choice into the address", async () => {
  show();
  expect(screen.getByRole("group", { name: t.label })).toBeInTheDocument();
  expect(pressed()).toEqual([t.choices.Today]);
  await userEvent.click(chip("Last30"));
  expect(push).toHaveBeenCalledExactlyOnceWith("/ar?period=Last30", { scroll: false });
});

it("shows the choice of the address, and goes back to today without writing it", async () => {
  address = "period=ThisMonth";
  show();
  expect(pressed()).toEqual([t.choices.ThisMonth]);
  await userEvent.click(chip("Today"));
  expect(push).toHaveBeenCalledExactlyOnceWith("/ar", { scroll: false });
});

it("asks for the days first, and changes nothing until they are sent", async () => {
  show();
  expect(screen.queryByLabelText(t.from)).not.toBeInTheDocument();
  await userEvent.click(chip("Custom"));
  expect(pressed()).toEqual([t.choices.Custom]);
  expect(push).not.toHaveBeenCalled();

  day(t.from, daysAgo(9));
  day(t.to, daysAgo(2));
  await userEvent.click(screen.getByRole("button", { name: t.apply }));
  expect(push).toHaveBeenCalledExactlyOnceWith(
    `/ar?period=Custom&from=${daysAgo(9)}&to=${daysAgo(2)}`,
    { scroll: false },
  );
});

it("closes the days again when she chooses something else", async () => {
  show();
  await userEvent.click(chip("Custom"));
  await userEvent.click(chip("Last7"));
  expect(screen.queryByLabelText(t.from)).not.toBeInTheDocument();
});

it("shows the chosen days of the address", () => {
  address = "period=Custom&from=2026-02-01&to=2026-02-10";
  show();
  expect(pressed()).toEqual([t.choices.Custom]);
  expect(screen.getByLabelText(t.from)).toHaveValue("2026-02-01");
  expect(screen.getByLabelText(t.to)).toHaveValue("2026-02-10");
});

it.each([
  ["the first day is missing", undefined, 1, t.from, t.missing],
  ["the last day is missing", 1, undefined, t.to, t.missing],
  ["they are backwards", 1, 5, t.to, t.backwards],
  ["one is after today", 1, -1, t.to, t.future],
  ["they are more than 366", 366, 0, t.to, t.tooLong],
])("says so at the field when %s", async (_what, from, to, field, text) => {
  show();
  await userEvent.click(chip("Custom"));
  if (from !== undefined) day(t.from, daysAgo(from));
  if (to !== undefined) day(t.to, daysAgo(to));
  await userEvent.click(screen.getByRole("button", { name: t.apply }));
  expect(screen.getByLabelText(field)).toHaveAccessibleDescription(text);
  expect(push).not.toHaveBeenCalled();
});
