import { isLocale } from "@dar-khadija/i18n";
import { notFound, redirect } from "next/navigation";

/** The first list opens: product types. */
export default async function LookupsPage({ params }: PageProps<"/[locale]/catalog/lookups">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  redirect(`/${locale}/catalog/lookups/product-types`);
}
