import { formatNumber } from "@dar-khadija/i18n";
import { Icon } from "@dar-khadija/ui";
import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { StoredImage } from "../StoredImage";
import { HomeList } from "./HomeList";
import { HomeSection } from "./HomeSection";
import type { SectionProps } from "./section-props";

export async function CategoryTiles({ section, first, locale }: SectionProps) {
  const t = await getTranslations({ locale, namespace: "storefront.home" });
  return (
    <HomeSection
      first={first}
      title={section.title}
      className="grid min-w-0 grid-cols-1 gap-4 md:gap-5"
    >
      {section.subtitle && <p className="wrap-anywhere">{section.subtitle}</p>}
      <HomeList
        first={first}
        items={section.tiles ?? []}
        className="flex gap-3 overflow-x-auto pb-1 md:flex-wrap md:gap-4 md:overflow-visible"
        itemClassName="w-19 flex-none md:min-w-0 md:flex-[1_1_180px]"
      >
        {(tile) => {
          const pieces = t("pieces", {
            count: tile.total,
            shown: formatNumber(tile.total, locale),
          });
          return (
            <Link
              href={`/${locale}/c/${tile.slug}`}
              prefetch={false}
              aria-label={`${tile.name} ${pieces}`}
              className="flex h-full flex-col items-center gap-2 rounded-lg text-center text-ink-heading transition-colors duration-base hover:text-accent-text focus-visible:-outline-offset-2 md:gap-3 md:bg-surface-brand md:px-4 md:py-6"
            >
              <span className="relative grid size-16 place-items-center overflow-hidden rounded-full bg-surface-brand md:size-18 md:bg-surface-raised">
                {tile.imageUrl ? (
                  <StoredImage
                    src={tile.imageUrl}
                    alt=""
                    fill
                    sizes="(min-width: 768px) 72px, 64px"
                    className="object-cover"
                  />
                ) : (
                  <Icon name="hanger" size={32} className="size-6 md:size-8" />
                )}
              </span>
              <span className="max-w-full text-caption wrap-anywhere md:text-heading-3">
                {tile.name}
              </span>
              <span className="hidden text-caption text-ink-muted md:block">{pieces}</span>
            </Link>
          );
        }}
      </HomeList>
    </HomeSection>
  );
}
