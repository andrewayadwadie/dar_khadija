import { FlutterLogo, ParallaxPattern } from "@dar-khadija/motion";
import logoMark from "@dar-khadija/ui/brand/logo-mark-transparent.png";
import pattern from "@dar-khadija/ui/brand/pattern-background.png";
import Image from "next/image";
import { StoredImage } from "../StoredImage";
import { BannerButton } from "./BannerButton";
import { HomeSection, HomeText, HomeTitle } from "./HomeSection";
import { heroLayout, heroPicture, heroText } from "./layout";
import type { SectionProps } from "./section-props";

const pictureSizes = "(min-width: 1024px) 45vw, 100vw";

/**
 * The dashboard's title, subtitle, picture and the page's one primary button. Without a picture
 * the logo floats on the butterfly pattern. A first hero is in the server's HTML and its picture
 * loads first, because the page's largest paint is one of the two.
 */
export function Hero(props: SectionProps) {
  const {
    first,
    section: { title, subtitle, imageUrl },
  } = props;
  const priority = first ? ({ preload: true, fetchPriority: "high" } as const) : {};

  return (
    <HomeSection first={first} className={heroLayout}>
      <div className={heroText}>
        <HomeTitle first={first} title={title} hero />
        <HomeText first={first} className="max-w-115 md:text-body-lg">
          {subtitle}
        </HomeText>
        <BannerButton {...props} />
      </div>
      <div className={heroPicture}>
        {imageUrl ? (
          <StoredImage
            src={imageUrl}
            alt=""
            fill
            sizes={pictureSizes}
            className="object-cover"
            {...priority}
          />
        ) : (
          <>
            <ParallaxPattern className="dark:opacity-20">
              <Image
                src={pattern}
                alt=""
                fill
                sizes={pictureSizes}
                className="object-cover"
                {...priority}
              />
            </ParallaxPattern>
            <FlutterLogo className="absolute inset-0 m-auto aspect-[585/817] h-3/4 lg:h-3/5">
              <Image src={logoMark} alt="" fill sizes="(min-width: 1024px) 300px, 160px" />
            </FlutterLogo>
          </>
        )}
      </div>
    </HomeSection>
  );
}
