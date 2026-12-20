import { expect, it } from "vitest";
import type { ProductImage } from "@/components/catalog/ProductImageManager";
import {
  changesIn,
  emptyProduct,
  matrixOf,
  mergeImages,
  mergeProduct,
  missingIn,
  toBody,
  type ProductValues,
} from "./product-form";

const image = (id: number, extra: Partial<ProductImage> = {}): ProductImage => ({
  id,
  url: `https://cdn.test/${id}-1600.webp`,
  width: 1600,
  height: 2000,
  widths: [1600],
  lqip: "",
  altAr: null,
  altEn: null,
  colorId: null,
  displayOrder: id,
  ...extra,
});
const complete: ProductValues = {
  ...emptyProduct,
  nameAr: "فستان",
  nameEn: "Dress",
  descriptionAr: { html: "<p>طويل</p>", json: "" },
  descriptionEn: { html: "<p>Long</p>", json: "" },
  price: "100",
  images: [image(1)],
};

it("says what publishing needs, by the rules of the API", () => {
  expect(missingIn(complete)).toEqual([]);
  expect(
    missingIn({
      ...complete,
      nameEn: "  ",
      descriptionEn: { html: "<p> </p>", json: "" },
      price: "0",
      images: [],
      matrix: {
        ...complete.matrix,
        rows: complete.matrix.rows.map((row) => ({ ...row, isActive: false })),
      },
    }),
  ).toEqual(["nameEn", "descriptionEn", "price", "image", "variant"]);
});

it("sends empty texts as null and the lookups as numbers", () => {
  const body = toBody(
    {
      ...complete,
      categoryId: "2",
      productTypeId: "1",
      ageGroupId: "3",
      materialId: "",
      compareAtPrice: "",
    },
    "00A1",
  );

  expect(body).toMatchObject({
    nameAr: "فستان",
    slug: null,
    shortDescriptionAr: null,
    descriptionHtmlEn: "<p>Long</p>",
    categoryId: 2,
    productTypeId: 1,
    ageGroupId: 3,
    materialId: null,
    price: 100,
    compareAtPrice: null,
    weightGrams: null,
    rowVersion: "00A1",
  });
});

it("reads the chosen colours and sizes from the variants", () => {
  expect(
    matrixOf([
      { id: 1, colorId: 3, sizeId: 5, sku: "A", stockQuantity: 2, isActive: true },
      { id: 2, colorId: 3, sizeId: 6, sku: null, stockQuantity: 0, isActive: false },
    ]),
  ).toEqual({
    colorIds: [3],
    sizeIds: [5, 6],
    rows: [
      { colorId: 3, sizeId: 5, sku: "A", stockQuantity: 2, isActive: true },
      { colorId: 3, sizeId: 6, sku: "", stockQuantity: 0, isActive: false },
    ],
  });
});

it("finds which saves the changes need", () => {
  const base = { ...complete, images: [image(1), image(2)] };

  expect(changesIn(base, base)).toEqual({
    fields: false,
    matrix: false,
    order: false,
    described: [],
    bestSeller: false,
  });
  expect(changesIn(base, { ...base, price: "120" }).fields).toBe(true);
  // The flag has its own call, so it is not a field change.
  expect(changesIn(base, { ...base, isBestSeller: true })).toMatchObject({
    fields: false,
    bestSeller: true,
  });
  const moved = changesIn(base, { ...base, images: [image(2), image(1, { altEn: "Front" })] });
  expect(moved).toMatchObject({ fields: false, order: true });
  expect(moved.described.map((each) => each.id)).toEqual([1]);
});

it("keeps her order and descriptions of the pictures, with the ones someone else added", () => {
  const base = [image(1), image(2)];
  const mine = [image(2), image(1, { colorId: 4 })];
  const latest = [image(1, { altAr: "أمام" }), image(2), image(3)];

  expect(mergeImages(base, mine, latest)).toEqual([
    image(2),
    image(1, { altAr: "أمام", colorId: 4 }),
    image(3),
  ]);
  // She moved nothing: the newest order stays, and a deleted picture is gone.
  expect(mergeImages(base, base, [image(2)])).toEqual([image(2)]);
});

it("puts her fields on top of the newest copy", () => {
  const latest = { ...complete, price: "200", nameAr: "فستان سهرة" };
  const merged = mergeProduct(complete, { ...complete, weightGrams: "650" }, latest);

  expect(merged).toMatchObject({ price: "200", nameAr: "فستان سهرة", weightGrams: "650" });
});
