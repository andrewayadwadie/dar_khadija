import { render, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import { StatTile, type StatTileProps } from "./StatTile";

const show = (props: Partial<StatTileProps> = {}) =>
  render(
    <dl>
      <StatTile label="مبيعات تم توصيلها" value="١٨٬٤٥٠ ج.م" {...props} />
    </dl>,
  );
const change = () => document.querySelector<HTMLElement>("[data-trend]");

it("says what the figure is, and what it counts", () => {
  show({ note: "بعد الخصم، بدون الشحن والمرتجعات." });
  expect(screen.getByRole("term")).toHaveTextContent("مبيعات تم توصيلها");
  expect(screen.getAllByRole("definition").map((part) => part.textContent)).toEqual([
    "١٨٬٤٥٠ ج.م",
    "بعد الخصم، بدون الشحن والمرتجعات.",
  ]);
  expect(change()).toBeNull();
});

it.each([
  ["up", "+١٢٪ عن أمس", "زيادة ١٢٪ عن أمس", "text-success"],
  ["down", "-٣٪ عن أمس", "انخفاض ٣٪ عن أمس", "text-danger"],
] as const)(
  "shows a change %s with its sign, and says it in words",
  (trend, text, spoken, tone) => {
    show({ change: { trend, text, spoken } });
    expect(change()).toHaveAttribute("data-trend", trend);
    expect(change()).toHaveClass(tone);
    // The sign alone is read out badly, so it is only drawn.
    expect(screen.getByText(text)).toHaveAttribute("aria-hidden", "true");
    expect(screen.getByText(spoken)).toHaveClass("sr-only");
  },
);

it.each(["بدون تغيير عن أمس", "لا توجد مبيعات سابقة للمقارنة"])(
  "says %j once, in words that are both seen and heard",
  (text) => {
    show({ change: { trend: "none", text } });
    expect(change()).toHaveClass("text-ink-muted");
    expect(screen.getAllByText(text)).toHaveLength(1);
    expect(screen.getByText(text)).not.toHaveAttribute("aria-hidden");
  },
);

it("holds the place of a figure and its change while they are on their way", () => {
  show({ value: undefined, change: "pending", note: "بعد الخصم" });
  // What it is about is known already.
  expect(screen.getByRole("term")).toHaveTextContent("مبيعات تم توصيلها");
  const [figure, pending, note] = screen.getAllByRole("definition");
  expect([figure?.textContent, pending?.textContent]).toEqual(["", ""]);
  expect(note).toHaveTextContent("بعد الخصم");
  expect(change()).toBeNull();
});
