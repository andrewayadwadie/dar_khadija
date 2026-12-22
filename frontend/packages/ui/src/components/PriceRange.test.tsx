import { fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { expect, it, vi } from "vitest";
import { LocaleProvider } from "../locale/LocaleProvider";
import { PriceRange } from "./PriceRange";

const onChange = vi.fn();

function Example({ start = [400, 2000] }: { start?: [number, number] }) {
  const [value, setValue] = useState(start);
  return (
    <PriceRange
      min={400}
      max={2000}
      value={value}
      onChange={(next) => {
        onChange(next);
        setValue(next);
      }}
      label="السعر"
      minLabel="من"
      maxLabel="إلى"
    />
  );
}

const low = () => screen.getByRole("slider", { name: "من" });
const high = () => screen.getByRole("slider", { name: "إلى" });
const move = (thumb: HTMLElement, price: number) =>
  fireEvent.change(thumb, { target: { value: String(price) } });

it("reads both prices out as money, in the page's digits", () => {
  const { unmount } = render(<Example />);
  expect(screen.getByRole("group", { name: "السعر" })).toBeInTheDocument();
  expect(low()).toHaveAttribute("aria-valuetext", expect.stringContaining("٤٠٠"));
  expect(high()).toHaveAttribute("aria-valuetext", expect.stringContaining("٢٬٠٠٠"));
  unmount();
  render(
    <LocaleProvider locale="en">
      <Example />
    </LocaleProvider>,
  );
  expect(high()).toHaveAttribute("aria-valuetext", expect.stringContaining("2,000"));
});

it("moves one end at a time", () => {
  render(<Example />);
  move(low(), 600);
  expect(onChange).toHaveBeenLastCalledWith([600, 2000]);
  move(high(), 1500);
  expect(onChange).toHaveBeenLastCalledWith([600, 1500]);
});

it("lets the thumbs meet but never cross", () => {
  render(<Example start={[600, 1000]} />);
  move(low(), 1800);
  expect(onChange).toHaveBeenLastCalledWith([1000, 1000]);
  move(high(), 500);
  expect(onChange).toHaveBeenLastCalledWith([1000, 1000]);
  expect(low()).toHaveValue("1000");
});

it("draws prices from outside its ends at the ends", () => {
  render(<Example start={[100, 9000]} />);
  expect(low()).toHaveValue("400");
  expect(high()).toHaveValue("2000");
});
