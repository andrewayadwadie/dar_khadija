import { isLocale } from "@dar-khadija/i18n";
import { setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { Main } from "@/components/Page";
import { titled } from "@/lib/metadata";
import { ProductEditor } from "../../editor/ProductEditor";

type Props = PageProps<"/[locale]/catalog/products/[id]/edit">;

/** The product's name is only known in the browser, which asks the API with her session. */
export const generateMetadata = titled((t) => t.catalog.products.title);

export default async function EditProductPage({ params }: Props) {
  const { locale, id } = await params;
  const productId = Number(id);
  if (!isLocale(locale) || !Number.isInteger(productId) || productId <= 0) notFound();
  setRequestLocale(locale);

  return (
    <Main>
      <ProductEditor key={productId} productId={productId} />
    </Main>
  );
}
