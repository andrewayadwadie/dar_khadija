import { isLocale } from "@dar-khadija/i18n";
import { setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { titled } from "@/lib/metadata";
import { ContactTab } from "./ContactTab";

export const generateMetadata = titled((t) => `${t.store.tabs.contact} | ${t.store.title}`);

export default async function ContactPage({
  params,
}: PageProps<"/[locale]/settings/store/contact">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);

  return <ContactTab />;
}
