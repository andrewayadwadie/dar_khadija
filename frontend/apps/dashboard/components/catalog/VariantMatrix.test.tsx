/* eslint-disable no-restricted-syntax -- the hex values are colours stored in the lookup list: data, not styling */
import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import { useState } from "react";
import { expect, it, vi } from "vitest";
import messages from "../../../../packages/i18n/src/messages/ar.json";
import { type Lookup, type MatrixValue, rowsFor, VariantMatrix } from "./VariantMatrix";

const { variants: v } = messages.dashboard.catalog;

const lookup = (id: number, nameAr: string, extra: Partial<Lookup> = {}): Lookup => ({
  id,
  nameAr,
  nameEn: nameAr,
  slug: `l${id}`,
  isActive: true,
  displayOrder: id,
  hex: null,
  minAge: null,
  maxAge: null,
  code: null,
  group: null,
  productCount: 0,
  ...extra,
});

const colors = [
  lookup(1, "أسود", { hex: "#111111" }),
  lookup(2, "وردي", { hex: "#e8a5b5" }),
  lookup(3, "زيتي", { hex: "#556b2f", isActive: false }),
];
const sizes = [
  lookup(10, "S", { code: "S", group: "Clothing" }),
  lookup(11, "M", { code: "M", group: "Clothing" }),
  lookup(12, "L", { code: "L", group: "Clothing" }),
  lookup(20, "38", { code: "38", group: "Shoes" }),
];

const single: MatrixValue = {
  colorIds: [],
  sizeIds: [],
  rows: [{ colorId: null, sizeId: null, sku: "", stockQuantity: 4, isActive: true }],
};

function Example({ start, readOnly }: { start: MatrixValue; readOnly?: boolean }) {
  const [value, setValue] = useState(start);
  return (
    <NextIntlClientProvider locale="ar" messages={messages}>
      <VariantMatrix
        value={value}
        onChange={(next) => {
          changes(next);
          setValue(next);
        }}
        colors={colors}
        sizes={sizes}
        lowStockThreshold={4}
        readOnly={readOnly}
      />
    </NextIntlClientProvider>
  );
}
const changes = vi.fn<(value: MatrixValue) => void>();

const rows = () => within(screen.getByRole("table")).getAllByRole("row").slice(1);
const last = () => changes.mock.lastCall?.[0] as MatrixValue;

it("starts with one row without colour or size", () => {
  render(<Example start={single} />);

  expect(rows()).toHaveLength(1);
  expect(screen.getByText(v.single)).toBeVisible();
  expect(screen.getByRole("spinbutton", { name: `${v.quantityOf} ${v.everything}` })).toHaveValue(
    4,
  );
});

it("makes a row for every colour and size she picks, in the order of the lists", async () => {
  render(<Example start={single} />);

  await userEvent.click(screen.getByRole("button", { name: "وردي" }));
  await userEvent.click(screen.getByRole("button", { name: "أسود" }));
  await userEvent.click(screen.getByRole("button", { name: "M" }));
  await userEvent.click(screen.getByRole("button", { name: "S" }));

  expect(screen.getByRole("button", { name: "أسود" })).toHaveAttribute("aria-pressed", "true");
  expect(last().colorIds).toEqual([1, 2]);
  expect(last().sizeIds).toEqual([10, 11]);
  expect(last().rows.map((row) => [row.colorId, row.sizeId])).toEqual([
    [1, 10],
    [1, 11],
    [2, 10],
    [2, 11],
  ]);
  expect(rows()).toHaveLength(4);
  expect(within(rows()[0] as HTMLElement).getByText("أسود")).toBeVisible();
  expect(screen.getByText("٢ × ٢ = ٤ متغيرات")).toBeVisible();
});

it("offers inactive colours only when the product already has them", () => {
  render(<Example start={single} />);

  expect(screen.queryByRole("button", { name: "زيتي" })).not.toBeInTheDocument();
});

it("shows the sizes of one group at a time", async () => {
  render(<Example start={single} />);

  expect(screen.queryByRole("button", { name: "38" })).not.toBeInTheDocument();
  await userEvent.selectOptions(screen.getByLabelText(v.sizeGroup), "Shoes");
  expect(screen.getByRole("button", { name: "38" })).toBeVisible();
  expect(screen.queryByRole("button", { name: "S" })).not.toBeInTheDocument();
});

it("steps the quantity, never below zero, and shows zero as out of stock", async () => {
  render(<Example start={single} />);
  const quantity = screen.getByRole("spinbutton", { name: `${v.quantityOf} ${v.everything}` });

  await userEvent.click(screen.getByRole("button", { name: `${v.decrease} ${v.everything}` }));
  expect(quantity).toHaveValue(3);
  expect(screen.getByText(v.low)).toBeVisible();

  fireEvent.change(quantity, { target: { value: "0" } });
  expect(screen.getByText(v.out)).toBeVisible();
  expect(screen.getByRole("button", { name: `${v.decrease} ${v.everything}` })).toBeDisabled();

  await userEvent.click(screen.getByRole("button", { name: `${v.increase} ${v.everything}` }));
  expect(last().rows[0]?.stockQuantity).toBe(1);
});

it("sets every quantity at once", async () => {
  render(
    <Example
      start={{
        colorIds: [1, 2],
        sizeIds: [],
        rows: [
          { colorId: 1, sizeId: null, sku: "", stockQuantity: 1, isActive: true },
          { colorId: 2, sizeId: null, sku: "", stockQuantity: 9, isActive: true },
        ],
      }}
    />,
  );

  await userEvent.type(screen.getByLabelText(v.setAll), "10");
  await userEvent.click(screen.getByRole("button", { name: v.apply }));

  expect(last().rows.map((row) => row.stockQuantity)).toEqual([10, 10]);
  expect(screen.getByText(/٢٠/)).toBeVisible();
});

it("edits the SKU, written left to right, and turns a row off", async () => {
  render(<Example start={single} />);

  const sku = screen.getByRole("textbox", { name: `${v.skuOf} ${v.everything}` });
  expect(sku).toHaveAttribute("dir", "ltr");
  await userEvent.type(sku, "DK-1");
  await userEvent.click(screen.getByRole("switch", { name: `${v.activeOf} ${v.everything}` }));

  expect(last().rows[0]).toMatchObject({ sku: "DK-1", isActive: false });
});

it("brings back what she typed when a colour returns", async () => {
  render(<Example start={single} />);

  await userEvent.click(screen.getByRole("button", { name: "أسود" }));
  const quantity = screen.getByRole("spinbutton", { name: `${v.quantityOf} أسود` });
  fireEvent.change(quantity, { target: { value: "7" } });
  await userEvent.click(screen.getByRole("button", { name: "أسود" }));
  await userEvent.click(screen.getByRole("button", { name: "أسود" }));

  expect(screen.getByRole("spinbutton", { name: `${v.quantityOf} أسود` })).toHaveValue(7);
});

it("only shows the matrix to an admin who may not change it", () => {
  render(<Example start={single} readOnly />);

  expect(screen.getByRole("button", { name: "أسود" })).toBeDisabled();
  expect(screen.getByRole("spinbutton")).toHaveAttribute("readonly");
  expect(screen.getByRole("switch")).toBeDisabled();
  expect(screen.queryByRole("button", { name: v.apply })).not.toBeInTheDocument();
});

it("keeps the stock of rows that stay", () => {
  const kept = rowsFor(
    [1],
    [10, 11],
    [{ colorId: 1, sizeId: 10, sku: "A", stockQuantity: 5, isActive: false }],
  );

  expect(kept).toEqual([
    { colorId: 1, sizeId: 10, sku: "A", stockQuantity: 5, isActive: false },
    { colorId: 1, sizeId: 11, sku: "", stockQuantity: 0, isActive: true },
  ]);
  expect(rowsFor([], [], [])).toEqual([
    { colorId: null, sizeId: null, sku: "", stockQuantity: 0, isActive: true },
  ]);
});
