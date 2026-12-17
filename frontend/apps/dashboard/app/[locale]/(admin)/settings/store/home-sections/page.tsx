import { isLocale } from "@dar-khadija/i18n";
import { setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { titled } from "@/lib/metadata";
import { HomeSectionsTab } from "./HomeSectionsTab";

export const generateMetadata = titled((t) => `${t.store.tabs.homeSections} | ${t.store.title}`);

export default async function HomeSectionsPage({
  params,
}: PageProps<"/[locale]/settings/store/home-sections">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);

  return <HomeSectionsTab />;
}
