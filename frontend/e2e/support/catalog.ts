import { crc32, deflateSync } from "node:zlib";
import { expect, type Page } from "@playwright/test";
import type { components } from "../../packages/api-client/src/schema";
import { dashboardUrl } from "./dashboard";

type ProductView = components["schemas"]["ProductView"];
type Lookup = { id: number; isActive: boolean };

/** The API as the signed-in admin: a fresh access token from her refresh cookie. */
async function token(page: Page) {
  const renewal = await page.request.post("/api/v1/admin/auth/refresh", {
    headers: { Origin: dashboardUrl },
  });
  return ((await renewal.json()) as { accessToken: string }).accessToken;
}

export async function api(
  page: Page,
  method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE",
  path: string,
  body?: object,
) {
  return page.request.fetch(`/api/v1/admin${path}`, {
    method,
    headers: { Authorization: `Bearer ${await token(page)}`, Origin: dashboardUrl },
    ...(body && { data: body }),
  });
}

export async function read<T>(page: Page, path: string): Promise<T> {
  const answer = await api(page, "GET", path);
  expect(answer.ok(), `GET ${path}`).toBe(true);
  return (await answer.json()) as T;
}

type Rgb = readonly [number, number, number];

/** A small PNG of one colour. */
const plain = (color: Rgb) => png(200, 250, () => color);

/** A PNG whose dots `paint` gives. */
export function png(width: number, height: number, paint: (x: number, y: number) => Rgb) {
  const chunk = (type: string, data: Buffer) => {
    const head = Buffer.alloc(4);
    head.writeUInt32BE(data.length);
    const named = Buffer.concat([Buffer.from(type, "ascii"), data]);
    const check = Buffer.alloc(4);
    check.writeUInt32BE(crc32(named));
    return Buffer.concat([head, named, check]);
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header.writeUInt8(8, 8); // 8 bits a channel
  header.writeUInt8(2, 9); // RGB
  const rows = Array.from({ length: height }, (_, y) => {
    const row = Buffer.alloc(1 + width * 3);
    for (let x = 0; x < width; x++) row.set(paint(x, y), 1 + x * 3);
    return row;
  });
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", header),
    chunk("IDAT", deflateSync(Buffer.concat(rows))),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

const nulls = (keys: string[]) => Object.fromEntries(keys.map((key) => [key, null]));

export async function addProductPicture(page: Page, id: number, picture: Rgb | Buffer) {
  const uploaded = await page.request.post(`/api/v1/admin/products/${id}/images`, {
    headers: { Authorization: `Bearer ${await token(page)}`, Origin: dashboardUrl },
    multipart: {
      files: {
        name: "listed.png",
        mimeType: "image/png",
        buffer: Buffer.isBuffer(picture) ? picture : plain(picture),
      },
    },
  });
  expect(uploaded.ok(), `picture: ${await uploaded.text()}`).toBe(true);
}

export async function makeCategory(
  page: Page,
  nameAr: string,
  nameEn: string,
  showOnHome: boolean,
  parentId: number | null = null,
) {
  const made = await api(page, "POST", "/categories", {
    nameAr,
    nameEn,
    parentId,
    ...nulls([
      "slug",
      "descriptionAr",
      "descriptionEn",
      "imageUrl",
      "bannerImageUrl",
      "seoTitleAr",
      "seoTitleEn",
      "seoDescriptionAr",
      "seoDescriptionEn",
    ]),
    showOnHome,
    homeProductsCount: 4,
    isActive: true,
  });
  expect(made.ok(), `make the shelf: ${await made.text()}`).toBe(true);
  return ((await made.json()) as { id: number }).id;
}

/**
 * A product with descriptions and one variant holding `stock` pieces; with `picture`, also an
 * image, and with `publish`, published.
 */
export async function makeProduct(
  page: Page,
  categoryId: number,
  name: { ar: string; en: string },
  {
    stock,
    picture = false,
    publish = false,
    price = 1250,
    compareAtPrice = null,
    details = {},
  }: {
    stock: number;
    picture?: boolean;
    publish?: boolean;
    price?: number;
    /** An old price above `price` puts the product on sale. */
    compareAtPrice?: number | null;
    /** Any other field of the product, such as its tags or its video. */
    details?: Partial<components["schemas"]["ProductBody"]>;
  },
) {
  const [type] = (await read<Lookup[]>(page, "/lookups/product-types")).filter((l) => l.isActive);
  const [age] = (await read<Lookup[]>(page, "/lookups/age-groups")).filter((l) => l.isActive);
  expect(type && age, "a product type and an age group").toBeTruthy();
  const made = await api(page, "POST", "/products", {
    ...nulls([
      "slug",
      "shortDescriptionAr",
      "shortDescriptionEn",
      "materialId",
      "fitId",
      "seasonId",
      "compareAtPrice",
      "costPrice",
      "newUntil",
      "careAr",
      "careEn",
      "modelInfoAr",
      "modelInfoEn",
      "videoUrl",
      "weightGrams",
      "searchKeywordsAr",
      "searchKeywordsEn",
      "seoTitleAr",
      "seoTitleEn",
      "seoDescriptionAr",
      "seoDescriptionEn",
      "tagIds",
      "occasionIds",
      "rowVersion",
    ]),
    nameAr: name.ar,
    nameEn: name.en,
    descriptionHtmlAr: "<p>قماش ناعم وتفصيل مريح.</p>",
    descriptionHtmlEn: "<p>Soft fabric and an easy cut.</p>",
    categoryId,
    productTypeId: type?.id,
    ageGroupId: age?.id,
    price,
    compareAtPrice,
    ...details,
  });
  expect(made.ok(), `make ${name.en}: ${await made.text()}`).toBe(true);
  const { id } = (await made.json()) as { id: number };

  const { rowVersion } = await read<ProductView>(page, `/products/${id}`);
  const saved = await api(page, "PUT", `/products/${id}/variants`, {
    rowVersion,
    colorIds: [],
    sizeIds: [],
    rows: [{ colorId: null, sizeId: null, sku: null, stockQuantity: stock, isActive: true }],
  });
  expect(saved.ok(), `variants: ${await saved.text()}`).toBe(true);

  if (picture) {
    await addProductPicture(page, id, [180, 90, 130]);
  }
  if (publish) {
    const published = await api(page, "POST", `/products/${id}/publish`);
    expect(published.ok(), `publish: ${await published.text()}`).toBe(true);
  }
  return id;
}
