import { expect, it } from "vitest";
import {
  addColumn,
  addRow,
  checkGuide,
  emptyGuide,
  removeColumn,
  removeRow,
  toGuideBody,
  toGuideValues,
} from "./size-guide-form";

const headers = [
  { headerAr: "المقاس", headerEn: "Size" },
  { headerAr: "الصدر", headerEn: "Bust" },
];

it("adds and removes a column in every row", () => {
  const start = addRow(emptyGuide(headers));
  const wider = addColumn(start);
  expect(wider.columns).toHaveLength(3);
  expect(wider.rows.every((row) => row.cells.length === 3)).toBe(true);

  const narrower = removeColumn({ ...wider, rows: [{ id: 1, cells: ["S", "86", "70"] }] }, 1);
  expect(narrower.columns.map((column) => column.headerEn)).toEqual(["Size", ""]);
  expect(narrower.rows[0]?.cells).toEqual(["S", "70"]);
});

it("removes only the row asked for", () => {
  const guide = addRow(addRow(emptyGuide(headers)));
  const ids = guide.rows.map((row) => row.id);
  expect(removeRow(guide, ids[1] ?? -1).rows.map((row) => row.id)).toEqual([ids[0], ids[2]]);
});

it("checks the Domain's rules before sending", () => {
  const guide = { ...emptyGuide(headers), titleAr: "دليل", titleEn: "" };
  expect(checkGuide(guide)).toEqual({
    target: { key: "targetRequired" },
    titleEn: { key: "titleRequired" },
  });

  const noHeader = {
    ...guide,
    target: "category:2",
    titleEn: "Guide",
    columns: [{ headerAr: "المقاس", headerEn: " " }],
  };
  expect(checkGuide({ ...noHeader, rows: [{ id: 1, cells: ["S"] }] })).toEqual({
    columns: { key: "headersRequired" },
  });
  expect(checkGuide({ ...guide, target: "type:1", titleEn: "Guide", rows: [] }).rows).toEqual({
    key: "rowsCount",
  });
  expect(
    checkGuide({ ...guide, target: "type:1", titleEn: "Guide", notesAr: "x".repeat(2001) }).notesAr,
  ).toEqual({
    key: "tooLong",
    max: 2000,
  });
});

it("sends the target as a category or a type, and trimmed cells", () => {
  const values = {
    ...emptyGuide(headers),
    target: "category:7",
    titleAr: " دليل الفساتين ",
    titleEn: "Dresses",
    rows: [{ id: 1, cells: [" S ", "86"] }],
  };
  expect(toGuideBody(values)).toEqual({
    categoryId: 7,
    productTypeId: null,
    titleAr: "دليل الفساتين",
    titleEn: "Dresses",
    columns: headers,
    rows: [["S", "86"]],
    notesAr: null,
    notesEn: null,
  });
  expect(toGuideBody({ ...values, target: "type:3" })).toMatchObject({
    categoryId: null,
    productTypeId: 3,
  });
});

it("reads a saved guide back into the form", () => {
  const values = toGuideValues({
    id: 1,
    categoryId: null,
    productTypeId: 4,
    titleAr: "عبايات",
    titleEn: "Abayas",
    columns: [{ headerAr: "المقاس", headerEn: "Size" }],
    rows: [["S"], ["M"]],
    notesAr: null,
    notesEn: "Loose fit",
  });
  expect(values.target).toBe("type:4");
  expect(values.rows.map((row) => row.cells)).toEqual([["S"], ["M"]]);
  expect(values.notesEn).toBe("Loose fit");
});
