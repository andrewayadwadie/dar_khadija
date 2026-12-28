import { readFile } from "node:fs/promises";
import { surface } from "@dar-khadija/ui/icons/surface.json";
import sharp from "sharp";
import { getProduct, getPublicSettings } from "../api";
import { categoryPicture } from "./category-picture";

async function draw(source: string) {
  const store = process.env.IMAGES_ADDRESS;
  if (!store) return null;
  try {
    const base = new URL(store);
    const url = new URL(source);
    const folder = base.pathname.replace(/\/$/, "") + "/";
    if (
      !["https:", "http:"].includes(url.protocol) ||
      url.origin !== base.origin ||
      !url.pathname.startsWith(folder) ||
      url.username ||
      url.password
    )
      return null;
    const response = await fetch(url.href, {
      redirect: "error",
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) return null;
    const bytes = await response.arrayBuffer();
    return await sharp(bytes, { limitInputPixels: 25000000 })
      .rotate()
      .resize(1200, 630, { fit: "contain", background: surface })
      .flatten({ background: surface })
      .jpeg({ quality: 85 })
      .toBuffer();
  } catch {
    // A missing, corrupt or slow image should not break a shared link.
    return null;
  }
}

export async function shareImage(kind: string, slug: string) {
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug) || slug.length > 200) return null;
  let picture: string | null | undefined;
  if (kind === "product") {
    const product = (await getProduct("ar", slug))?.product;
    if (!product) return null;
    picture = product.images[0]?.url;
  } else if (kind === "category") {
    picture = await categoryPicture(slug);
    if (picture === undefined) return null;
  } else return null;
  const image = picture && (await draw(picture));
  if (image) return image;
  const fallback = (await getPublicSettings("ar")).seoDefaults.imageUrl;
  if (fallback && fallback !== picture) {
    const brand = await draw(fallback);
    if (brand) return brand;
  }
  return readFile(new URL("../../public/share.jpg", import.meta.url));
}
