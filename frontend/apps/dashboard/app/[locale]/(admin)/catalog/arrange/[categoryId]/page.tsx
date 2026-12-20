import { isLocale } from "@dar-khadija/i18n";
import { setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { Main } from "@/components/Page";
import { titled } from "@/lib/metadata";
import { ArrangeProducts } from "./ArrangeProducts";

type Props = PageProps<"/[locale]/catalog/arrange/[categoryId]">;

/** The category's name is only known in the browser, which asks the API with her session. */
export const generateMetadata = titled((t) => t.catalog.arrange.metaTitle);

export default async function ArrangePage({ params }: Props) {
  const { locale, categoryId } = await params;
  const id = Number(categoryId);
  if (!isLocale(locale) || !Number.isInteger(id) || id <= 0) notFound();
  setRequestLocale(locale);

  return (
    <Main>
      <ArrangeProducts key={id} categoryId={id} />
    </Main>
  );
}
