import { render, screen, within } from "@testing-library/react";
import { expect, it } from "vitest";
import { DataTable } from "./DataTable";

const table = {
  caption: "الأكثر مبيعاً",
  columns: [
    { id: "name", header: "المنتج", cell: (row: { id: string; sold: string }) => row.id },
    { id: "sold", header: "المبيعات", cell: (row: { id: string; sold: string }) => row.sold },
  ],
  rowKey: (row: { id: string }) => row.id,
  empty: "مفيش مبيعات لسه",
};

it("is a named table with column headers", () => {
  render(<DataTable {...table} rows={[{ id: "فستان", sold: "٤٨" }]} />);
  const element = screen.getByRole("table", { name: "الأكثر مبيعاً" });
  expect(within(element).getAllByRole("columnheader")).toHaveLength(2);
  expect(within(element).getByRole("cell", { name: "٤٨" })).toBeInTheDocument();
});

it("says when there is nothing", () => {
  render(<DataTable {...table} rows={[]} />);
  expect(screen.getByRole("cell", { name: "مفيش مبيعات لسه" })).toHaveAttribute("colspan", "2");
});

it("shows placeholders while loading, not the empty message", () => {
  render(<DataTable {...table} rows={[]} loading />);
  expect(screen.getByRole("table")).toHaveAttribute("aria-busy", "true");
  expect(screen.queryByText("مفيش مبيعات لسه")).toBeNull();
});
