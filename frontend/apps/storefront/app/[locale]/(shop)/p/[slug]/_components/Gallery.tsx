"use client";

import type { Locale } from "@dar-khadija/i18n";
import { ProductGallery } from "@dar-khadija/ui";
import { storedImageOptions } from "@/components/StoredImage";
import type { ProductDetailView } from "@/lib/api";
import { useProductSelection } from "./selection";

/** The share of the page the main picture takes in the two-column layout of page.tsx. */
const sizes = "(min-width: 1280px) 640px, (min-width: 1024px) 52vw, (min-width: 768px) 44vw, 100vw";

/**
 * The product's pictures for the chosen colour: only the pictures linked to it, or all of them when
 * it has none or no colour is chosen. A new colour starts again at its first picture.
 */
export function Gallery({
  locale,
  product,
}: {
  locale: Locale;
  product: Pick<ProductDetailView, "name" | "images" | "videoUrl">;
}) {
  const { selection } = useProductSelection();
  const { colorId } = selection;
  const linked = colorId == null ? [] : product.images.filter((image) => image.colorId === colorId);
  const shown = linked.length > 0 ? linked : product.images;
  const poster = product.images[0]?.url;

  return (
    <ProductGallery
      key={linked.length > 0 ? colorId : "all"}
      locale={locale}
      sizes={sizes}
      images={shown.map((image) => ({
        url: image.url,
        width: image.width,
        height: image.height,
        alt: image.alt ?? product.name,
        blurDataURL: image.lqip || undefined,
      }))}
      video={product.videoUrl ? { url: product.videoUrl, poster } : null}
      {...storedImageOptions}
    />
  );
}
