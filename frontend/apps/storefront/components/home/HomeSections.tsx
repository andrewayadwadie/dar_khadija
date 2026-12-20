import type { Locale } from "@dar-khadija/i18n";
import { Button } from "@dar-khadija/ui";
import logo from "@dar-khadija/ui/brand/logo-full-on-pattern.png";
import Image from "next/image";
import type { HomeSectionContent } from "@/lib/api";
import { StoredImage } from "../StoredImage";
import { BestSellers } from "./BestSellers";
import { CategoryRows } from "./CategoryRows";
import { CategoryTiles } from "./CategoryTiles";
import { HomeSection, HomeTitle } from "./HomeSection";
import { heroLayout, heroPicture, heroText, homeLayout, newsletterLayout } from "./layout";

export interface SectionProps {
  section: HomeSectionContent;
  first: boolean;
  locale: Locale;
}

function BannerButton({ section, locale }: SectionProps) {
  const { buttonText, buttonLink } = section;
  if (!buttonText || !buttonLink) return null;
  const local = buttonLink.startsWith("/") && !/^\/(ar|en)(?:[/?#]|$)/.test(buttonLink);
  const hero = section.type === "Hero";
  return (
    <Button
      href={local ? `/${locale}${buttonLink}` : buttonLink}
      prefetch={false}
      variant={hero ? "primary" : "secondary"}
      iconEnd={hero ? "arrow-end" : undefined}
      size="lg"
      className="h-auto! min-h-13.5 max-w-full py-2 whitespace-normal! wrap-anywhere md:w-fit"
    >
      {buttonText}
    </Button>
  );
}

function Hero(props: SectionProps) {
  const {
    first,
    section: { title, subtitle, imageUrl },
  } = props;
  const picture = {
    fill: true,
    sizes: "(min-width: 1024px) 45vw, 100vw",
    className: imageUrl ? "object-cover" : "object-cover object-[center_65%]",
    preload: first,
    fetchPriority: first ? "high" : "auto",
  } as const;
  return (
    <HomeSection first={first} className={heroLayout}>
      <div className={heroText}>
        <HomeTitle first={first} title={title} hero />
        {subtitle && <p className="max-w-115 wrap-anywhere md:text-body-lg">{subtitle}</p>}
        <BannerButton {...props} />
      </div>
      <div className={heroPicture}>
        {imageUrl ? (
          <StoredImage src={imageUrl} alt="" {...picture} />
        ) : (
          <Image src={logo} alt="" {...picture} />
        )}
      </div>
    </HomeSection>
  );
}

function PromoBand(props: SectionProps) {
  const { section, first } = props;
  return (
    <HomeSection
      first={first}
      className="flex flex-col gap-6 rounded-xl bg-accent-soft p-6 md:flex-row md:flex-wrap md:items-center md:justify-between md:p-12"
    >
      <div className="grid min-w-0 max-w-140 gap-2">
        <HomeTitle first={first} title={section.title} />
        {section.subtitle && <p className="wrap-anywhere md:text-body-lg">{section.subtitle}</p>}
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
      {section.subtitle && <p className="wrap-anywhere">{section.subtitle}</p>}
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
