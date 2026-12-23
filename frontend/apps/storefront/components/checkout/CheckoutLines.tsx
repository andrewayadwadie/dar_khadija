import type { Locale } from "@dar-khadija/i18n";
import { CartItem } from "@dar-khadija/ui";
import { useTranslations } from "next-intl";
import { useId } from "react";
import type { Quote } from "@/lib/checkout/seenQuote";
import type { CartLine } from "@/lib/shop/shopStore";
import { useLineText } from "../cart/useLineText";
import { storedImageOptions } from "../StoredImage";

/** What she orders, with what changed since she last saw it. What cannot be ordered stands apart, with the reason. */
export function CheckoutLines({
  quote: { lines, leftOut },
  locale,
}: {
  quote: Pick<Quote, "lines" | "leftOut">;
  locale: Locale;
}) {
  const t = useTranslations("storefront.checkout.pieces");
  const describe = useLineText(locale);
  const id = useId();

  const piece = (line: CartLine, note: string[]) => (
    <li key={line.variantId} className="last:*:border-b-0">
      <CartItem
        name={line.name}
        variant={describe(line).variant}
        image={line.image?.url}
        blurDataURL={line.image?.lqip}
        {...storedImageOptions}
        price={line.unitPrice}
        quantity={line.quantity}
        unavailable={!line.available}
        note={note}
        locale={locale}
        readOnly
      />
    </li>
  );

  return (
    <>
      <ul className="-my-4">{lines.map((line) => piece(line, describe(line).note))}</ul>
      {leftOut.length > 0 && (
        <section aria-labelledby={id} className="rounded-md bg-surface-sunken px-4 pt-4">
          <h3 id={id} className="text-title text-ink-heading">
            {t("leftOut")}
          </h3>
          <ul>
            {leftOut.map((line) =>
              piece(line, [
                line.warnings.includes("OUT_OF_STOCK") ? t("soldOut") : t("unavailable"),
              ]),
            )}
          </ul>
        </section>
      )}
    </>
  );
}
