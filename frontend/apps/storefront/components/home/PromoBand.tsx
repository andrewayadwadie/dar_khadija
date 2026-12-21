import { StoredImage } from "../StoredImage";
import { BannerButton } from "./BannerButton";
import { HomeSection, HomeText, HomeTitle } from "./HomeSection";
import type { SectionProps } from "./section-props";

export function PromoBand(props: SectionProps) {
  const { section, first } = props;
  if (!section.title?.trim()) return null;
  return (
    <HomeSection
      first={first}
      className="flex flex-col gap-6 rounded-lg bg-accent-soft px-5 py-6 md:rounded-xl md:flex-row md:flex-wrap md:items-center md:justify-between md:p-12"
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
