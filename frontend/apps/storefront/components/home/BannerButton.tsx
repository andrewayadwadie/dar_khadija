import { Button } from "@dar-khadija/ui";
import type { SectionProps } from "./section-props";

/** The hero's is the page's one primary button; every other banner uses a secondary one. */
export function BannerButton({ section, locale }: SectionProps) {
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
