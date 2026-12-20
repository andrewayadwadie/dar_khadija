import { isLocale } from "@dar-khadija/i18n";
import { setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { Main } from "@/components/Page";
import { titled } from "@/lib/metadata";
import { SizeGuides } from "./SizeGuides";

export const generateMetadata = titled(
  (t) => `${t.catalog.lookups.kinds["size-guides"].tab} · ${t.catalog.lookups.title}`,
);

export default async function SizeGuidesPage({
  params,
}: PageProps<"/[locale]/catalog/lookups/size-guides">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);

  return (
    <Main>
      <SizeGuides />
    </Main>
  );
}
