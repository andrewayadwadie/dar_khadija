import { describe, expect, it } from "vitest";
import {
  chooseColor,
  colorAvailable,
  defaultSelection,
  fromAvailability,
  isSoldOut,
  lineLimit,
  offeredSizes,
  sizesFor,
  type VariantRow,
  variantFor,
} from "./variants";

const BLACK = 1;
const ROSE = 2;
const S = 10;
const M = 11;
const L = 12;

// Black: S and M sold out, L low with 2. Rose: every size.
const rows: VariantRow[] = [
  { id: 101, colorId: BLACK, sizeId: S, stock: "out" },
  { id: 102, colorId: BLACK, sizeId: M, stock: "out" },
  { id: 103, colorId: BLACK, sizeId: L, stock: "low", lowStockCount: 2 },
  { id: 201, colorId: ROSE, sizeId: S, stock: "inStock" },
  { id: 202, colorId: ROSE, sizeId: M, stock: "inStock" },
  { id: 203, colorId: ROSE, sizeId: L, stock: "inStock" },
];
const options = { colors: 2, sizes: 3 };

describe("sizes for a colour", () => {
  it("lists only the sizes that can be sold in the chosen colour", () => {
    expect([...sizesFor(rows, BLACK)]).toEqual([L]);
    expect([...sizesFor(rows, ROSE)]).toEqual([S, M, L]);
  });

  it("lists every size sold in any colour before a colour is chosen", () => {
    expect(sizesFor(rows, null)).toEqual(new Set([S, M, L]));
  });

  it("knows a colour is available while one of its variants can be sold", () => {
    const soldOut = rows.map((row) =>
      row.colorId === BLACK ? { ...row, stock: "out" as const } : row,
    );
    expect(colorAvailable(rows, BLACK)).toBe(true);
    expect(colorAvailable(soldOut, BLACK)).toBe(false);
  });

  it("keeps the size when the new colour sells it and clears it otherwise", () => {
    expect(chooseColor(rows, { colorId: ROSE, sizeId: L }, BLACK)).toEqual({
      colorId: BLACK,
      sizeId: L,
    });
    expect(chooseColor(rows, { colorId: ROSE, sizeId: M }, BLACK)).toEqual({
      colorId: BLACK,
      sizeId: null,
    });
  });
});

/** The product page, where she can wait for what is sold out (016). Black is not made in XL. */
describe("sold-out choices she may wait for", () => {
  const XL = 13;
  const withXl: VariantRow[] = [...rows, { id: 204, colorId: ROSE, sizeId: XL, stock: "out" }];

  it("lists the sizes that a colour is made in, sold out or not", () => {
    expect(offeredSizes(withXl, BLACK)).toEqual(new Set([S, M, L]));
    expect(offeredSizes(withXl, ROSE)).toEqual(new Set([S, M, L, XL]));
    expect(offeredSizes(withXl, null)).toEqual(new Set([S, M, L, XL]));
  });

  it("keeps a size that is sold out in the new colour, and clears one it is not made in", () => {
    const sizes = offeredSizes(withXl, BLACK);
    expect(chooseColor(withXl, { colorId: ROSE, sizeId: M }, BLACK, sizes)).toEqual({
      colorId: BLACK,
      sizeId: M,
    });
    expect(chooseColor(withXl, { colorId: ROSE, sizeId: XL }, BLACK, sizes)).toEqual({
      colorId: BLACK,
      sizeId: null,
    });
  });

  it("knows when nothing that her choice still allows can be sold", () => {
    expect(isSoldOut(withXl, { colorId: BLACK, sizeId: M })).toBe(true);
    expect(isSoldOut(withXl, { colorId: BLACK, sizeId: L })).toBe(false);
    // Half a choice: rose has every size but XL, and XL is sold out in every colour.
    expect(isSoldOut(withXl, { colorId: ROSE, sizeId: null })).toBe(false);
    expect(isSoldOut(withXl, { colorId: null, sizeId: M })).toBe(false);
    expect(isSoldOut(withXl, { colorId: null, sizeId: XL })).toBe(true);
    expect(isSoldOut(withXl, { colorId: null, sizeId: null })).toBe(false);
  });

  it("asks for another choice when the address names a pair that is not made", () => {
    expect(isSoldOut(withXl, { colorId: BLACK, sizeId: XL })).toBe(false);
    const nothingLeft = withXl.map((row) => ({ ...row, stock: "out" as const }));
    expect(isSoldOut(nothingLeft, { colorId: BLACK, sizeId: XL })).toBe(true);
    expect(isSoldOut(nothingLeft, { colorId: null, sizeId: null })).toBe(true);
    expect(isSoldOut([], { colorId: null, sizeId: null })).toBe(false);
  });
});

describe("variant for a colour × size", () => {
  it("finds the variant once both are chosen", () => {
    expect(variantFor(rows, { colorId: ROSE, sizeId: L }, options)?.id).toBe(203);
    expect(variantFor(rows, { colorId: BLACK, sizeId: M }, options)?.stock).toBe("out");
  });

  it("finds nothing while the choice is incomplete", () => {
    expect(variantFor(rows, { colorId: ROSE, sizeId: null }, options)).toBeUndefined();
    expect(variantFor(rows, { colorId: null, sizeId: L }, options)).toBeUndefined();
  });

  it("needs only the options the product has", () => {
    const colours: VariantRow[] = [
      { id: 1, colorId: BLACK, sizeId: null, stock: "inStock" },
      { id: 2, colorId: ROSE, sizeId: null, stock: "inStock" },
    ];
    expect(variantFor(colours, { colorId: ROSE, sizeId: null }, { colors: 2, sizes: 0 })?.id).toBe(
      2,
    );
    const single: VariantRow[] = [{ id: 9, colorId: null, sizeId: null, stock: "inStock" }];
    expect(variantFor(single, { colorId: null, sizeId: null }, { colors: 0, sizes: 0 })?.id).toBe(
      9,
    );
  });
});

describe("default selection", () => {
  it("chooses the only colour and the only size for her", () => {
    const selection = defaultSelection([ROSE], [M]);
    expect(selection).toEqual({ colorId: ROSE, sizeId: M });
    const one: VariantRow[] = [{ id: 7, colorId: ROSE, sizeId: M, stock: "inStock" }];
    expect(variantFor(one, selection, { colors: 1, sizes: 1 })?.id).toBe(7);
  });

  it("leaves a choice of several open", () => {
    expect(defaultSelection([BLACK, ROSE], [S, M, L])).toEqual({ colorId: null, sizeId: null });
    expect(defaultSelection([], [])).toEqual({ colorId: null, sizeId: null });
  });
});

describe("line limit and the 006 wire format", () => {
  it("stops at the low-stock count when low and at ten otherwise", () => {
    expect(lineLimit({ id: 1, colorId: null, sizeId: null, stock: "low", lowStockCount: 3 })).toBe(
      3,
    );
    // The shop can call 15 pieces low; a line still holds ten.
    expect(lineLimit({ id: 1, colorId: null, sizeId: null, stock: "low", lowStockCount: 15 })).toBe(
      10,
    );
    expect(lineLimit({ id: 1, colorId: null, sizeId: null, stock: "inStock" })).toBe(10);
    expect(lineLimit({ id: 1, colorId: null, sizeId: null, stock: "out" })).toBe(0);
    expect(lineLimit(undefined)).toBe(0);
  });

  it("turns inStock and lowStockCount into a stock status", () => {
    expect(
      fromAvailability({ id: 1, colorId: 2, sizeId: 3, inStock: true, lowStockCount: 2 }),
    ).toEqual({
      id: 1,
      colorId: 2,
      sizeId: 3,
      stock: "low",
      lowStockCount: 2,
    });
    expect(fromAvailability({ id: 1, inStock: true }).stock).toBe("inStock");
    expect(fromAvailability({ id: 1, inStock: false }).stock).toBe("out");
  });
});
