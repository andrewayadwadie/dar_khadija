import { isLocale } from "@dar-khadija/i18n";
import { setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { titled } from "@/lib/metadata";
import { AnnouncementTab } from "./AnnouncementTab";

export const generateMetadata = titled((t) => `${t.store.tabs.announcement} | ${t.store.title}`);

export default async function AnnouncementPage({
  params,
}: PageProps<"/[locale]/settings/store/announcement">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);

  return <AnnouncementTab />;
}
