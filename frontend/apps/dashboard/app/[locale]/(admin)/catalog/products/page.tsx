import { isLocale } from "@dar-khadija/i18n";
import { setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Main } from "@/components/Page";
import { titled } from "@/lib/metadata";
import { ProductList } from "./ProductList";

export const generateMetadata = titled((t) => t.catalog.products.title);

export default async function ProductsPage({ params }: PageProps<"/[locale]/catalog/products">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);

  return (
    <Main>
      {/* The filters are in the address, which is only known in the browser. */}
      <Suspense>
        <ProductList />
      </Suspense>
    </Main>
  );
}
