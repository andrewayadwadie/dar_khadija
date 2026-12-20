import { isLocale } from "@dar-khadija/i18n";
import { setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { Main } from "@/components/Page";
import { titled } from "@/lib/metadata";
import { BestSellers } from "./BestSellers";

export const generateMetadata = titled((t) => t.catalog.bestSellers.title);

export default async function BestSellersPage({
  params,
}: PageProps<"/[locale]/catalog/best-sellers">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);

  return (
    <Main>
      <BestSellers />
    </Main>
  );
}
