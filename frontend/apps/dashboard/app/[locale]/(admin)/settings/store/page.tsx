import { isLocale } from "@dar-khadija/i18n";
import { notFound, redirect } from "next/navigation";

/** The menu leads here. The first tab is the contact details. */
export default async function StorePage({ params }: PageProps<"/[locale]/settings/store">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  redirect(`/${locale}/settings/store/contact`);
}
