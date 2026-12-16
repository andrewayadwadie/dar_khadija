import { isLocale, type Locale, type Messages } from "@dar-khadija/i18n";
import appleIcon from "@dar-khadija/ui/icons/apple-touch-icon.png";
import favicon from "@dar-khadija/ui/icons/favicon.png";
import type { Metadata } from "next";
import { getMessages, getTranslations } from "next-intl/server";

/** What every page starts from; a page only adds its own title. */
export async function createMetadata(locale: Locale): Promise<Metadata> {
  const t = await getTranslations({ locale, namespace: "dashboard.meta" });
  return {
    title: { default: t("title"), template: t("template") },
    icons: { icon: favicon.src, apple: appleIcon.src },
    robots: { index: false, follow: false },
  };
}

/** A page's generateMetadata, with the title chosen from the dashboard's messages. */
export function titled(choose: (messages: Messages["dashboard"]) => string) {
  return async ({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> => {
    const { locale } = await params;
    if (!isLocale(locale)) return {};
    return { title: choose((await getMessages({ locale })).dashboard) };
  };
}
