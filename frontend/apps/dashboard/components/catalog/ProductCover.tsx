import type { components } from "@dar-khadija/api-client";
import { cx, Icon } from "@dar-khadija/ui";

/** In CSS pixels: beside a name in a table, and in the rows of a list to choose from. */
const SIZES = { md: 56, sm: 40 };

/** A product's cover in a fixed box, so a picture that arrives late does not move the row. */
export function ProductCover({
  cover,
  size = "md",
}: {
  cover: components["schemas"]["ProductListItem"]["cover"];
  size?: keyof typeof SIZES;
}) {
  const side = SIZES[size];
  const box = cx(
    "grid flex-none place-items-center overflow-hidden rounded-sm bg-surface-sunken",
    size === "md" ? "size-14" : "size-10",
  );
  if (!cover) {
    return (
      <span className={box}>
        <Icon name="hanger" size={20} className="text-ink-muted" />
      </span>
    );
  }
  // Sharp on a screen with two pixels to a point.
  const width = Math.min(...cover.widths.filter((w) => w >= 2 * side), Math.max(...cover.widths));
  return (
    <span
      className={box}
      style={{ backgroundImage: `url(${cover.lqip})`, backgroundSize: "cover" }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- the API already made the sizes */}
      <img
        src={cover.url.replace(/-\d+\.webp$/, `-${width}.webp`)}
        alt=""
        width={side}
        height={side}
        loading="lazy"
        className="size-full object-cover"
      />
    </span>
  );
}
