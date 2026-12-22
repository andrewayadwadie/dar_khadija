/**
 * Which colours, sizes and variants a shopper can choose, shared by the card's quick-add sheet (006) and the
 * product page (007). Pure: both feed it rows from the API, the page from its first read or the 006
 * availability refresh, so the two never disagree about what is sold out.
 */

export type Stock = "inStock" | "low" | "out";

/** The most pieces of one variant in the bag (007, FR-002a). */
export const MAX_PER_LINE = 10;

export interface VariantRow {
  id: number;
  colorId: number | null;
  sizeId: number | null;
  stock: Stock;
  /** Only for a low variant: the one stock number a public answer may show. */
  lowStockCount?: number | null;
}

export interface Selection {
  colorId: number | null;
  sizeId: number | null;
}

/** A row of the 006 availability answer (`inStock` + optional `lowStockCount`) as a page row. */
export function fromAvailability(choice: {
  id: number;
  colorId?: number | null;
  sizeId?: number | null;
  inStock: boolean;
  lowStockCount?: number | null;
}): VariantRow {
  const low = choice.inStock && choice.lowStockCount != null;
  return {
    id: choice.id,
    colorId: choice.colorId ?? null,
    sizeId: choice.sizeId ?? null,
    stock: !choice.inStock ? "out" : low ? "low" : "inStock",
    ...(low && { lowStockCount: choice.lowStockCount }),
  };
}

export const sellable = (row: VariantRow) => row.stock !== "out";

/** A colour is available while any of its variants can be sold. */
export function colorAvailable(rows: readonly VariantRow[], colorId: number) {
  return rows.some((row) => row.colorId === colorId && sellable(row));
}

/** The sizes that can be sold in a colour, or in any colour before one is chosen. */
export function sizesFor(rows: readonly VariantRow[], colorId: number | null) {
  return new Set(
    rows
      .filter((row) => sellable(row) && (colorId === null || row.colorId === colorId))
      .map((row) => row.sizeId)
      .filter((id) => id !== null),
  );
}

/** The variant for a colour × size, or undefined while the choice is incomplete or does not exist. */
export function variantFor(
  rows: readonly VariantRow[],
  { colorId, sizeId }: Selection,
  options: { colors: number; sizes: number },
) {
  if ((options.colors > 0 && colorId === null) || (options.sizes > 0 && sizeId === null))
    return undefined;
  return rows.find(
    (row) =>
      (options.colors === 0 || row.colorId === colorId) &&
      (options.sizes === 0 || row.sizeId === sizeId),
  );
}

/**
 * What is chosen before the shopper touches anything: a single colour or a single size is chosen for her,
 * so a product with one variant needs no picker at all.
 */
export function defaultSelection(
  colorIds: readonly number[],
  sizeIds: readonly number[],
): Selection {
  return {
    colorId: colorIds.length === 1 ? (colorIds[0] ?? null) : null,
    sizeId: sizeIds.length === 1 ? (sizeIds[0] ?? null) : null,
  };
}

/**
 * The selection after choosing a colour: the size stays when it can be sold in the new colour and is
 * cleared otherwise.
 */
export function chooseColor(rows: readonly VariantRow[], selection: Selection, colorId: number) {
  const keep = selection.sizeId !== null && sizesFor(rows, colorId).has(selection.sizeId);
  return { colorId, sizeId: keep ? selection.sizeId : null };
}

/** Where the quantity stepper stops: the low-stock count for a low variant, and never past 10. */
export function lineLimit(row: VariantRow | undefined) {
  if (!row || row.stock === "out") return 0;
  const left = row.stock === "low" && row.lowStockCount ? row.lowStockCount : MAX_PER_LINE;
  return Math.min(left, MAX_PER_LINE);
}
