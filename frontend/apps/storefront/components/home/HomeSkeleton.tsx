import { Shimmer } from "@dar-khadija/motion";
import {
  heroLayout,
  heroPicture,
  heroText,
  homeLayout,
  newsletterLayout,
} from "@/components/home/layout";

export function HomeSkeleton() {
  return (
    <div aria-hidden="true" className={homeLayout}>
      <div className={heroLayout}>
        <div className={heroText}>
          <Shimmer className="h-30 w-4/5 rounded-md max-[360px]:h-45 ltr:h-45 sm:rtl:h-15 sm:ltr:h-30 md:rtl:h-19 md:ltr:h-38 lg:h-30" />
          <Shimmer className="h-13.5 rounded-pill md:w-44" />
        </div>
        <Shimmer className={heroPicture} />
      </div>
      <div className={newsletterLayout}>
        <Shimmer className="h-9.5 w-2/3 rounded-md max-[360px]:h-19 md:w-64" />
      </div>
    </div>
  );
}
