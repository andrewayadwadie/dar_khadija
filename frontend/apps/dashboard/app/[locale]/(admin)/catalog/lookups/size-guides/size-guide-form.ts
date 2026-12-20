import type { components } from "@dar-khadija/api-client";

export type SizeGuideView = components["schemas"]["SizeGuideView"];
export type SizeGuideBody = components["schemas"]["SizeGuideBody"];

/** The same limits as SizeGuide and SizeGuideTable in the Domain. */
export const LIMITS = { columns: 12, rows: 40, text: 40, title: 120, notes: 2000 } as const;

export interface GuideColumn {
  headerAr: string;
  headerEn: string;
}

/** A row has its own id, so that it keeps its place while dragged. */
export interface GuideRow {
  id: number;
  cells: string[];
}

export interface GuideValues {
  /** "category:12" or "type:3"; "" when not chosen yet. */
  target: string;
  titleAr: string;
  titleEn: string;
  columns: GuideColumn[];
  rows: GuideRow[];
  notesAr: string;
  notesEn: string;
}

let lastRow = 0;
export const newRowId = () => ++lastRow;

export const targetOf = (view: Pick<SizeGuideView, "categoryId" | "productTypeId">) =>
  view.categoryId !== null
    ? `category:${view.categoryId}`
    : view.productTypeId !== null
      ? `type:${view.productTypeId}`
      : "";

/** A new guide starts as the usual table: size, bust, waist and hips. */
export const emptyGuide = (headers: GuideColumn[]): GuideValues => ({
  target: "",
  titleAr: "",
  titleEn: "",
  columns: headers,
  rows: [{ id: newRowId(), cells: headers.map(() => "") }],
  notesAr: "",
  notesEn: "",
});

export const toGuideValues = (view: SizeGuideView): GuideValues => ({
  target: targetOf(view),
  titleAr: view.titleAr,
  titleEn: view.titleEn,
  columns: view.columns.map((column) => ({
    headerAr: column.headerAr ?? "",
    headerEn: column.headerEn ?? "",
  })),
  rows: view.rows.map((cells) => ({ id: newRowId(), cells: [...cells] })),
  notesAr: view.notesAr ?? "",
  notesEn: view.notesEn ?? "",
});

export function toGuideBody(values: GuideValues): SizeGuideBody {
  const [kind, id] = values.target.split(":");
  const text = (value: string) => value.trim() || null;
  return {
    categoryId: kind === "category" ? Number(id) : null,
    productTypeId: kind === "type" ? Number(id) : null,
    titleAr: text(values.titleAr),
    titleEn: text(values.titleEn),
    columns: values.columns.map((column) => ({
      headerAr: column.headerAr.trim(),
      headerEn: column.headerEn.trim(),
    })),
    rows: values.rows.map((row) => row.cells.map((cell) => cell.trim())),
    notesAr: text(values.notesAr),
    notesEn: text(values.notesEn),
  };
}

export const addColumn = (values: GuideValues): GuideValues => ({
  ...values,
  columns: [...values.columns, { headerAr: "", headerEn: "" }],
  rows: values.rows.map((row) => ({ ...row, cells: [...row.cells, ""] })),
});

export const removeColumn = (values: GuideValues, at: number): GuideValues => ({
  ...values,
  columns: values.columns.filter((_, index) => index !== at),
  rows: values.rows.map((row) => ({ ...row, cells: row.cells.filter((_, index) => index !== at) })),
});

export const addRow = (values: GuideValues): GuideValues => ({
  ...values,
  rows: [...values.rows, { id: newRowId(), cells: values.columns.map(() => "") }],
});

export const removeRow = (values: GuideValues, id: number): GuideValues => ({
  ...values,
  rows: values.rows.filter((row) => row.id !== id),
});

/** What is wrong, by the field it is shown under. */
export type GuideErrors = Partial<
  Record<
    "target" | "titleAr" | "titleEn" | "columns" | "rows" | "notesAr" | "notesEn",
    GuideProblem
  >
>;

export type GuideProblem =
  | {
      key:
        | "targetRequired"
        | "targetTaken"
        | "titleRequired"
        | "headersRequired"
        | "columnsCount"
        | "rowsCount";
    }
  | { key: "tooLong"; max: number }
  /** The API's own sentence, when it refused a field the form had let through. */
  | { key: "fromApi"; text: string };

/** The rules of the Domain, checked before sending so that each shows next to its field. */
export function checkGuide(values: GuideValues): GuideErrors {
  const errors: GuideErrors = {};
  const long = (value: string, max: number) => value.trim().length > max;
  if (!values.target) errors.target = { key: "targetRequired" };
  for (const field of ["titleAr", "titleEn"] as const) {
    if (!values[field].trim()) errors[field] = { key: "titleRequired" };
    else if (long(values[field], LIMITS.title))
      errors[field] = { key: "tooLong", max: LIMITS.title };
  }
  if (values.columns.length === 0 || values.columns.length > LIMITS.columns) {
    errors.columns = { key: "columnsCount" };
  } else if (values.columns.some((column) => !column.headerAr.trim() || !column.headerEn.trim())) {
    errors.columns = { key: "headersRequired" };
  } else if (
    values.columns.some(
      (column) => long(column.headerAr, LIMITS.text) || long(column.headerEn, LIMITS.text),
    )
  ) {
    errors.columns = { key: "tooLong", max: LIMITS.text };
  }
  if (values.rows.length === 0 || values.rows.length > LIMITS.rows) {
    errors.rows = { key: "rowsCount" };
  } else if (values.rows.some((row) => row.cells.some((cell) => long(cell, LIMITS.text)))) {
    errors.rows = { key: "tooLong", max: LIMITS.text };
  }
  for (const field of ["notesAr", "notesEn"] as const) {
    if (long(values[field], LIMITS.notes)) errors[field] = { key: "tooLong", max: LIMITS.notes };
  }
  return errors;
}
