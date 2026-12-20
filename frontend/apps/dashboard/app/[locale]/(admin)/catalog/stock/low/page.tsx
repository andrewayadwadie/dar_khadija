import { isLocale } from "@dar-khadija/i18n";
import { setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { Main } from "@/components/Page";
import { titled } from "@/lib/metadata";
import { LowStock } from "./LowStock";

export const generateMetadata = titled((t) => t.catalog.lowStock.title);

export default async function LowStockPage({ params }: PageProps<"/[locale]/catalog/stock/low">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);

  return (
    <Main>
      <LowStock />
    </Main>
  );
}
