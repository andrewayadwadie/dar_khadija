import { isLocale } from "@dar-khadija/i18n";
import { setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { Main } from "@/components/Page";
import { titled } from "@/lib/metadata";
import { ProductEditor } from "../editor/ProductEditor";

export const generateMetadata = titled(
  (t) => `${t.catalog.editor.newTitle} | ${t.catalog.products.title}`,
);

export default async function NewProductPage({
  params,
}: PageProps<"/[locale]/catalog/products/new">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);

  return (
    <Main>
      <ProductEditor productId={null} />
    </Main>
  );
}
