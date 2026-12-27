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

const two = {
  label: "المبيعات كل يوم",
  columns: ["اليوم", "تم توصيلها", "متوقعة"],
  bars: [
    {
      id: "1",
      label: "١ ديسمبر",
      value: 600,
      text: "٦٠٠",
      stacked: { value: 200, text: "٢٠٠", total: "٨٠٠" },
      hint: "١ ديسمبر: تم توصيل ٦٠٠، متوقع ٢٠٠",
    },
    {
      id: "2",
      label: "٢ ديسمبر",
      value: 0,
      text: "٠",
      stacked: { value: 400, text: "٤٠٠", total: "٤٠٠" },
    },
    {
      id: "3",
      label: "٣ ديسمبر",
      value: 700,
      text: "٧٠٠",
      stacked: { value: 0, text: "٠", total: "٧٠٠" },
    },
  ],
} satisfies Partial<BarChartProps>;
const stacked = () => [...document.querySelectorAll<HTMLElement>("[data-stacked]")];

it("stacks a second number on the first, both on the scale of the highest sum", () => {
  show(two);
  expect(bars().map((bar) => bar.style.blockSize)).toEqual(["75%", "0%", "87.5%"]);
  // What is zero has no edge of its own.
  expect(stacked().map((bar) => bar.style.blockSize)).toEqual(["25%", "50%"]);
  const picture = document.querySelector<HTMLElement>("[data-chart]");
  expect(picture && within(picture).getByText("٨٠٠")).toBeInTheDocument();
  expect(document.querySelector("[title]")).toHaveAttribute(
    "title",
    "١ ديسمبر: تم توصيل ٦٠٠، متوقع ٢٠٠",
  );
});

it("names both numbers in a legend, and gives each a column of the table", () => {
  show(two);
  const legend = document.querySelector<HTMLElement>("[data-legend]");
  expect([...(legend?.children ?? [])].map((entry) => entry.textContent)).toEqual([
    "تم توصيلها",
    "متوقعة",
  ]);
  // The table says it already.
  expect(legend?.closest("[aria-hidden]")).not.toBeNull();
  const rows = within(screen.getByRole("table", { name: "المبيعات كل يوم" })).getAllByRole("row");
  expect(rows.map((row) => [...row.children].map((cell) => cell.textContent))).toEqual([
    ["اليوم", "تم توصيلها", "متوقعة"],
    ["١ ديسمبر", "٦٠٠", "٢٠٠"],
    ["٢ ديسمبر", "٠", "٤٠٠"],
    ["٣ ديسمبر", "٧٠٠", "٠"],
  ]);
});

it("has something to draw when only the second number is over zero", () => {
  show({ ...two, bars: two.bars.slice(1, 2) });
  expect(screen.getByRole("table")).toBeInTheDocument();
});

it("has no legend and no second column for one number", () => {
  show();
  expect(document.querySelector("[data-legend]")).toBeNull();
  expect(stacked()).toEqual([]);
});
