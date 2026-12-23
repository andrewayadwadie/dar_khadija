import type { Locale } from "@dar-khadija/i18n";
import { CartItem } from "@dar-khadija/ui";
import type { CartLine } from "@/lib/shop/shopStore";
import { storedImageOptions } from "../StoredImage";
import { useLineText } from "./useLineText";

interface CartLineRowProps {
  line: CartLine;
  locale: Locale;
  quantity: number;
  busy: boolean;
  onQuantity: (quantity: number) => void;
  onRemove: () => void;
}

/** One line of the bag, with what changed since she last saw it. One that cannot be bought any more only offers to be removed. */
export function CartLineRow({
  line,
  locale,
  quantity,
  busy,
  onQuantity,
  onRemove,
}: CartLineRowProps) {
  const describe = useLineText(locale);
  return (
    <CartItem
      name={line.name}
      {...describe(line)}
      // The page of a product that is hidden now would only say that it was not found.
      href={line.available ? `/${locale}/p/${line.slug}` : undefined}
      image={line.image?.url}
      blurDataURL={line.image?.lqip}
      {...storedImageOptions}
      price={line.unitPrice}
      quantity={quantity}
      max={line.maxQuantity}
      onQuantity={onQuantity}
      onRemove={onRemove}
      busy={busy}
      unavailable={!line.available}
      locale={locale}
    />
  );
}
