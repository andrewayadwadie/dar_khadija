import { render, screen, within } from "@testing-library/react";
import { expect, it } from "vitest";
import { LocaleProvider } from "../locale/LocaleProvider";
import { BarChart, type BarChartProps } from "./BarChart";

const show = (props: Partial<BarChartProps> = {}) =>
  render(
    <LocaleProvider locale="ar">
      <div dir="rtl">
        <BarChart
          label="الاستخدام كل يوم"
          columns={["اليوم", "مرات الاستخدام"]}
          bars={[
            { id: "2026-04-01", label: "١ أبريل", value: 2, text: "٢" },
            { id: "2026-04-02", label: "٢ أبريل", value: 0, text: "٠" },
            { id: "2026-04-03", label: "٣ أبريل", value: 8, text: "٨" },
          ]}
          empty="لم يُستخدم بعد."
          {...props}
        />
      </div>
    </LocaleProvider>,
  );
const bars = () => [...document.querySelectorAll<HTMLElement>("[data-bar]")];

it("gives the numbers as a table to screen readers", () => {
  show();
  const table = screen.getByRole("table", { name: "الاستخدام كل يوم" });
  expect(
    within(table)
      .getAllByRole("columnheader")
      .map((cell) => cell.textContent),
  ).toEqual(["اليوم", "مرات الاستخدام"]);
  expect(
    within(table)
      .getAllByRole("row")
      .map((row) => row.textContent),
  ).toEqual(["اليوممرات الاستخدام", "١ أبريل٢", "٢ أبريل٠", "٣ أبريل٨"]);
  // The picture says nothing more, so it is not read out a second time.
  expect(document.querySelector("[data-bars]")?.closest("[aria-hidden]")).not.toBeNull();
});

it("draws the days in reading order, each as high as its share of the most", () => {
  show();
  expect(bars().map((bar) => bar.style.blockSize)).toEqual(["25%", "0%", "100%"]);
  // The page's direction decides where time starts: nothing here says left or right.
  expect(document.querySelector("[data-bars]")?.outerHTML).not.toMatch(/\b(left|right|dir=)/);
});

it("labels the most and the first and last day", () => {
  show();
  const picture = document.querySelector<HTMLElement>("[data-chart]");
  if (!picture) throw new Error("There must be a picture");
  expect(within(picture).getByText("٨")).toBeInTheDocument();
  expect(within(picture).getByText("١ أبريل")).toBeInTheDocument();
  expect(within(picture).getByText("٣ أبريل")).toBeInTheDocument();
  expect(within(picture).queryByText("٢ أبريل")).not.toBeInTheDocument();
});

it("names a single day once", () => {
  show({ bars: [{ id: "a", label: "١ أبريل", value: 1, text: "١" }] });
  const picture = document.querySelector<HTMLElement>("[data-chart]");
  expect(picture && within(picture).getAllByText("١ أبريل")).toHaveLength(1);
});

it("says so in words when there is nothing to draw", () => {
  show({ bars: [{ id: "a", label: "١ أبريل", value: 0, text: "٠" }] });
  expect(screen.getByText("لم يُستخدم بعد.")).toBeInTheDocument();
  expect(screen.queryByRole("table")).not.toBeInTheDocument();
  expect(bars()).toEqual([]);
});
