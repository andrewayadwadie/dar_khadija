import { isLocale } from "@dar-khadija/i18n";
import { setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { Main } from "@/components/Page";
import { titled } from "@/lib/metadata";
import { Categories } from "./Categories";

export const generateMetadata = titled((t) => t.catalog.categories.title);

export default async function CategoriesPage({
  params,
}: PageProps<"/[locale]/catalog/categories">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);

  return (
    <Main>
      <Categories />
    </Main>
  );
}
