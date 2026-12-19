import { isLocale } from "@dar-khadija/i18n";
import { setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { titled } from "@/lib/metadata";
import { ShippingTab } from "./ShippingTab";

export const generateMetadata = titled((t) => `${t.store.tabs.shipping} | ${t.store.title}`);

export default async function ShippingPage({
  params,
}: PageProps<"/[locale]/settings/store/shipping">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);

  return <ShippingTab />;
}
