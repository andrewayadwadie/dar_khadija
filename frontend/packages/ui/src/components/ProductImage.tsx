import Image, { type StaticImageData } from "next/image";
import type { ReactNode } from "react";
import { cx } from "../cx";
import { Icon } from "./Icon";

export interface ProductImageProps {
  src?: string | StaticImageData;
  alt: string;
  blurDataURL?: string;
  unoptimized?: boolean;
  /** How wide it is on the page, so the browser loads the right file. */
  sizes: string;
  iconSize?: number;
  className?: string;
  imageClassName?: string;
  children?: ReactNode;
}

/** Always 3:4, so nothing moves when the photo arrives. */
export function ProductImage({
  src,
  alt,
  blurDataURL,
  unoptimized,
  sizes,
  iconSize = 40,
  className,
  imageClassName,
  children,
}: ProductImageProps) {
  return (
    <div className={cx("relative aspect-product overflow-hidden bg-surface-brand", className)}>
      {src ? (
        <Image
          src={src}
          alt={alt}
          placeholder={blurDataURL ? "blur" : "empty"}
          blurDataURL={blurDataURL}
          unoptimized={unoptimized}
          fill
          sizes={sizes}
          className={cx("object-cover", imageClassName)}
        />
      ) : (
        <div className={cx("grid size-full place-items-center text-ink-muted", imageClassName)}>
          <Icon name="hanger" size={iconSize} />
        </div>
      )}
      {children}
    </div>
  );
}
