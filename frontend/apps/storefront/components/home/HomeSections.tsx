import type { Locale } from "@dar-khadija/i18n";
import type { HomeSectionContent } from "@/lib/api";
import { StoredImage } from "../StoredImage";
import { BannerButton } from "./BannerButton";
import { BestSellers } from "./BestSellers";
import { CategoryRows } from "./CategoryRows";
import { CategoryTiles } from "./CategoryTiles";
import { Hero } from "./Hero";
import { HomeSection, HomeText, HomeTitle } from "./HomeSection";
import { homeLayout, newsletterLayout } from "./layout";
import type { SectionProps } from "./section-props";

function PromoBand(props: SectionProps) {
  const { section, first } = props;
  return (
    <HomeSection
      first={first}
      className="flex flex-col gap-6 rounded-xl bg-accent-soft p-6 md:flex-row md:flex-wrap md:items-center md:justify-between md:p-12"
    >
      <div className="grid min-w-0 max-w-140 gap-2">
        <HomeTitle first={first} title={section.title} />
        <HomeText first={first} className="md:text-body-lg">
          {section.subtitle}
        </HomeText>
      </div>
      {section.imageUrl && (
        <div className="relative h-48 w-full overflow-hidden rounded-lg md:w-64">
          <StoredImage
            src={section.imageUrl}
            alt=""
            fill
            sizes="(min-width: 768px) 256px, 100vw"
            className="object-cover"
          />
        </div>
      )}
      <BannerButton {...props} />
    </HomeSection>
  );
}

function Newsletter({ section, first }: SectionProps) {
  return (
    <HomeSection first={first} title={section.title} className={newsletterLayout}>
      <HomeText first={first}>{section.subtitle}</HomeText>
    </HomeSection>
  );
}

function componentFor(section: HomeSectionContent) {
  switch (section.type) {
    case "CategoryTiles":
      return section.tiles?.length ? CategoryTiles : null;
    case "BestSellers":
      return section.products?.length ? BestSellers : null;
    case "CategoryRows":
      return section.rows?.length ? CategoryRows : null;
    case "Hero":
      return Hero;
    case "PromoBand":
      return section.title ? PromoBand : null;
    case "Newsletter":
      return Newsletter;
    default:
      return null;
  }
}

export function HomeSections({
  sections,
  locale,
}: {
  sections: HomeSectionContent[];
  locale: Locale;
}) {
  const shown = sections.flatMap((section) => {
    const Component = componentFor(section);
    return Component ? [{ section, Component }] : [];
  });
  if (!shown.length) return null;
  return (
    <div className={homeLayout}>
      {shown.map(({ section, Component }, index) => (
        <Component key={section.type} section={section} first={index === 0} locale={locale} />
      ))}
    </div>
  );
}
