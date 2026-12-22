import type { Locale } from "@dar-khadija/i18n";
import { RevealWords } from "@dar-khadija/motion";
import type { ReactNode } from "react";
import { HomeList } from "@/components/home/HomeList";
import { StoreProductCard } from "@/components/StoreProductCard";
import type { ProductCardView } from "@/lib/api";

/**
 * A sideways row of cards, like the home rows: two and a peek on a phone, three on a tablet, four from lg.
 * The columns have a fixed width, so cards that replace the skeletons never move what is around them.
 */
export const ROW_CLASS =
  "relative grid grid-flow-col auto-cols-[calc((100%_-_1.5rem)/2.2)] snap-x snap-mandatory gap-3 overflow-x-auto pb-1 md:auto-cols-[calc((100%_-_3rem)/3.3)] md:gap-4 lg:auto-cols-[calc((100%_-_6rem)/4.3)] lg:gap-6";

const SIZES = "(min-width: 1024px) 23vw, (min-width: 768px) 30vw, 45vw";

/** The titled section under the product's two columns (007 US6). */
export function ProductCardsSection({
  id,
  title,
  children,
}: {
  id: string;
  title: string;
  children: ReactNode;
}) {
  return (
    <section aria-labelledby={id} className="grid min-w-0 grid-cols-1 gap-4 md:gap-5">
      <h2 id={id} className="font-display wrap-anywhere text-heading-2 text-ink-heading">
        <RevealWords>{title}</RevealWords>
      </h2>
      {children}
    </section>
  );
}

export function ProductCardsRow({
  products,
  locale,
}: {
  products: ProductCardView[];
  locale: Locale;
}) {
  return (
    <HomeList
      first={false}
      items={products}
      className={ROW_CLASS}
      itemClassName="min-w-0 snap-start wrap-anywhere"
    >
      {(product) => <StoreProductCard product={product} locale={locale} sizes={SIZES} />}
    </HomeList>
  );
}
