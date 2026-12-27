// @vitest-environment node
import sharp from "sharp";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { shareImage } from "./share-image";
const store = vi.hoisted(() => ({ image: null as string | null, fallback: null as string | null }));
vi.mock("../api", () => ({
  getProduct: async (_locale: string, slug: string) =>
    slug === "unknown" ? null : { product: { images: store.image ? [{ url: store.image }] : [] } },
  getCategories: async () => [{ slug: "dresses", imageUrl: store.image, children: [] }],
  getPublicSettings: async () => ({ seoDefaults: { imageUrl: store.fallback } }),
}));
const fetchImage = vi.fn();
beforeEach(async () => {
  store.image = store.fallback = null;
  const webp = await sharp({ create: { width: 40, height: 70, channels: 3, background: "red" } })
    .webp()
    .toBuffer();
  vi.stubGlobal(
    "fetch",
    fetchImage.mockReset().mockImplementation(async () => new Response(new Uint8Array(webp))),
  );
  vi.stubEnv("IMAGES_ADDRESS", "https://cdn.test/shop");
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

it("keeps the whole picture on a wide JPEG, with redirects disabled", async () => {
  store.image = "https://cdn.test/shop/a.webp";
  const bytes = await shareImage("product", "dress");
  if (!bytes) throw new Error("Missing product preview");
  expect(fetchImage).toHaveBeenCalledWith(
    store.image,
    expect.objectContaining({ redirect: "error" }),
  );
  expect(await sharp(bytes).metadata()).toMatchObject({
    format: "jpeg",
    width: 1200,
    height: 630,
  });
  const pixel = async (x: number) =>
    sharp(bytes).extract({ left: x, top: 315, width: 1, height: 1 }).raw().toBuffer();
  expect((await pixel(600))[1]).toBeLessThan(10);
  expect((await pixel(10))[1]).toBeGreaterThan(220);
});
it("falls back to settings, then to brand artwork, and rejects unknown items", async () => {
  store.fallback = "https://cdn.test/shop/setting.webp";
  await shareImage("category", "dresses");
  expect(fetchImage).toHaveBeenCalledOnce();
  store.fallback = null;
  const brand = await shareImage("product", "dress");
  if (!brand) throw new Error("Missing brand preview");
  expect(await sharp(brand).metadata()).toMatchObject({
    width: 1200,
    height: 630,
    format: "jpeg",
  });
  expect(await shareImage("product", "unknown")).toBeNull();
  expect(await shareImage("category", "unknown")).toBeNull();
});
it.each([
  "https://cdn.test.evil.test/shop/a.webp",
  "https://cdn.test/other/a.webp",
  "https://cdn.test/shop/../a.webp",
  "http://cdn.test/shop/a.webp",
  "https://cdn.test/shopper/a.webp",
])("never fetches %s", async (url) => {
  store.image = store.fallback = url;
  await shareImage("product", "dress");
  expect(fetchImage).not.toHaveBeenCalled();
});
