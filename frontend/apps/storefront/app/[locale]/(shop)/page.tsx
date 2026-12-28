import { isLocale } from "@dar-khadija/i18n";
import { setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { HomeSections } from "@/components/home/HomeSections";
import { createHomeMetadata } from "@/lib/metadata";
import { HomeJsonLd } from "@/lib/seo/jsonld";
import { getHome, getPublicSettings } from "@/lib/api";

/** Match the tagged fetch in lib/api.ts. */
export const revalidate = 25;

export async function generateMetadata({ params }: PageProps<"/[locale]">) {
  const { locale } = await params;
  return isLocale(locale) ? createHomeMetadata(locale) : {};
}

export default async function HomePage({ params }: PageProps<"/[locale]">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);
  const [{ sections }, settings] = await Promise.all([getHome(locale), getPublicSettings(locale)]);

  return (
    <>
      <HomeJsonLd locale={locale} settings={settings} />
      <HomeSections sections={sections} locale={locale} />
    </>
  );
}
