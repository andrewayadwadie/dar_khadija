import type { components } from "@dar-khadija/api-client";
import type { Locale } from "@dar-khadija/i18n";
import Link from "next/link";
import { StoreProductCard } from "../StoreProductCard";
import { HomeList } from "./HomeList";
import { HomeSection, HomeTitle } from "./HomeSection";

interface ProductRowProps {
  title: string;
  href: string;
  seeAll: string;
  products: components["schemas"]["ProductCardView"][];
  locale: Locale;
  first: boolean;
}

export function ProductRow({ title, href, seeAll, products, locale, first }: ProductRowProps) {
  return (
    <HomeSection first={first} className="grid min-w-0 grid-cols-1 gap-4 md:gap-5">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-4">
        <HomeTitle first={first} title={title} href={href} />
        <Link
          href={href}
          aria-label={`${seeAll} ${title}`}
          prefetch={false}
          className="inline-flex min-h-11 items-center text-label text-accent-text"
        >
          <span className="underline-grow">{seeAll}</span>
        </Link>
      </div>
      <HomeList
        first={first}
        items={products}
        className="relative grid grid-flow-col auto-cols-[calc((100%_-_1.5rem)/2.2)] snap-x snap-mandatory gap-3 overflow-x-auto pb-1 lg:grid-flow-row lg:grid-cols-4 lg:gap-6 lg:overflow-visible"
        itemClassName="min-w-0 snap-start wrap-anywhere"
      >
        {(product, index) => (
          <StoreProductCard
            product={product}
            locale={locale}
            eager={first && index < 2}
            sizes="(min-width: 1024px) 25vw, 45vw"
          />
        )}
      </HomeList>
    </HomeSection>
  );
}
