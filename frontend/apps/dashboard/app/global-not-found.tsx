import { defaultLocale, isLocale } from "@dar-khadija/i18n";
import { LOCALE_HEADER } from "@dar-khadija/i18n/routing";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { headers } from "next/headers";
import { Document } from "@/components/Document";
import { NotFoundContent } from "@/components/NotFoundContent";
import { Shell } from "@/components/Shell";
import { createMetadata } from "@/lib/metadata";

async function requestedLocale() {
  const locale = (await headers()).get(LOCALE_HEADER);
  return isLocale(locale) ? locale : defaultLocale;
}

export async function generateMetadata(): Promise<Metadata> {
  const locale = await requestedLocale();
  const t = await getTranslations({ locale, namespace: "dashboard" });
  return {
    ...(await createMetadata(locale)),
    title: t("meta.template").replace("%s", t("notFound.title")),
  };
}

/**
 * For addresses that match no page. It is its own document, because it has no [locale] layout.
 * A page that calls notFound() shows [locale]/not-found.tsx instead.
 */
export default async function GlobalNotFound() {
  const locale = await requestedLocale();

  return (
    <Document locale={locale}>
      <Shell locale={locale} whileLoading="page">
        <NotFoundContent locale={locale} />
      </Shell>
    </Document>
  );
}
