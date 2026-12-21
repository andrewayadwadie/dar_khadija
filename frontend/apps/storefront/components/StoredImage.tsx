import Image, { type ImageProps } from "next/image";

export const storedImageOptions = { unoptimized: !process.env.IMAGES_ADDRESS };

/**
 * A picture that an admin uploaded. Next.js makes smaller copies of it only when the build knew where
 * uploads are; without that it would refuse to draw the page at all.
 */
export function StoredImage({ alt, ...props }: ImageProps) {
  return <Image {...props} alt={alt} {...storedImageOptions} />;
}
