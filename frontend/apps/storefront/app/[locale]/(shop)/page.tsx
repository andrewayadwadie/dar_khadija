import { isLocale } from "@dar-khadija/i18n";
import { setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { HomeSections } from "@/components/home/HomeSections";
import { getHome } from "@/lib/api";

/** Match the tagged fetch in lib/api.ts. */
export const revalidate = 25;

export default async function HomePage({ params }: PageProps<"/[locale]">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);
  const { sections } = await getHome(locale);

  return <HomeSections sections={sections} locale={locale} />;
}
