import type { Locale } from "@dar-khadija/i18n";
import type { HomeSectionContent } from "@/lib/api";

export interface SectionProps {
  section: HomeSectionContent;
  first: boolean;
  locale: Locale;
}
