import { isLocale } from "@dar-khadija/i18n";
import { setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { titled } from "@/lib/metadata";
import { SeoTab } from "./SeoTab";

export const generateMetadata = titled((t) => `${t.store.tabs.seo} | ${t.store.title}`);

export default async function SeoPage({ params }: PageProps<"/[locale]/settings/store/seo">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);

  return <SeoTab />;
}
