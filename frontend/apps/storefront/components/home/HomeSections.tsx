import type { Locale } from "@dar-khadija/i18n";
import type { HomeSectionContent } from "@/lib/api";
import { BestSellers } from "./BestSellers";
import { CategoryRows } from "./CategoryRows";
import { CategoryTiles } from "./CategoryTiles";
import { CustomerReviews } from "./CustomerReviews";
import { Hero } from "./Hero";
import { NewIn } from "./NewIn";
import { Newsletter } from "./Newsletter";
import { PromoBand } from "./PromoBand";
import { homeLayout } from "./layout";

function componentFor(section: HomeSectionContent) {
  switch (section.type) {
    case "CategoryTiles":
      return section.tiles?.length ? CategoryTiles : null;
    case "BestSellers":
      return section.products?.length ? BestSellers : null;
    case "NewIn":
      return section.products?.length ? NewIn : null;
    case "CategoryRows":
      return section.rows?.length ? CategoryRows : null;
    case "Hero":
      return Hero;
    case "PromoBand":
      return section.title?.trim() ? PromoBand : null;
    case "CustomerReviews":
      return section.reviews?.length ? CustomerReviews : null;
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
