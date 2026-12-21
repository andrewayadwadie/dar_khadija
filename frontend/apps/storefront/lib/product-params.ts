import { parseAsString } from "nuqs";
import type { Selection } from "./variants";

/**
 * The colour and size in a product page's address (`?color=12&size=M`), so a shared link opens on the same
 * choice. The colour is its id, the size its code (an id works too). Anything that is not one of this
 * product's options is ignored. Kept apart from the listing parameters (lib/listing-params.ts): a listing
 * never reads these.
 */
export const productParsers = {
  color: parseAsString,
  size: parseAsString,
};

/** Changing the choice rewrites the address in place: no server round trip, no history entry per tap. */
export const productParamOptions = { shallow: true, history: "replace", scroll: false } as const;

interface Options {
  colors: readonly { id: number }[];
  sizes: readonly { id: number; code: string }[];
}

const sameCode = (a: string, b: string) => a.localeCompare(b, "en", { sensitivity: "base" }) === 0;

/** The address's choice, keeping only values this product offers. */
export function selectionFromParams(
  params: { color: string | null; size: string | null },
  { colors, sizes }: Options,
): Selection {
  const color =
    params.color === null ? undefined : colors.find((c) => String(c.id) === params.color);
  const code = params.size;
  const size =
    code === null
      ? undefined
      : (sizes.find((s) => sameCode(s.code, code)) ?? sizes.find((s) => String(s.id) === code));
  return { colorId: color?.id ?? null, sizeId: size?.id ?? null };
}

/** The address for a choice. An option the product does not have leaves no parameter. */
export function paramsFromSelection({ colorId, sizeId }: Selection, { colors, sizes }: Options) {
  return {
    color: colors.length > 1 && colorId !== null ? String(colorId) : null,
    size: sizes.length > 1 ? (sizes.find((s) => s.id === sizeId)?.code ?? null) : null,
  };
}
