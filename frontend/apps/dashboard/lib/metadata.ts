import type { Locale } from "@dar-khadija/i18n";
import appleIcon from "@dar-khadija/ui/icons/apple-touch-icon.png";
import favicon from "@dar-khadija/ui/icons/favicon.png";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

/** What every page starts from; a page only adds its own title. */
export async function createMetadata(locale: Locale): Promise<Metadata> {
  const t = await getTranslations({ locale, namespace: "dashboard.meta" });
  return {
    title: { default: t("title"), template: t("template") },
    icons: { icon: favicon.src, apple: appleIcon.src },
    robots: { index: false, follow: false },
  };
}
