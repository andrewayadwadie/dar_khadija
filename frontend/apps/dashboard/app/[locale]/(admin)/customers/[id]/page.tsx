import { isLocale } from "@dar-khadija/i18n";
import { setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { Main } from "@/components/Page";
import { titled } from "@/lib/metadata";
import { CustomerView } from "./CustomerView";

/** Without her name, which would stay in the history of the browser. */
export const generateMetadata = titled((t) => t.orders.customer);

export default async function CustomerPage({ params }: PageProps<"/[locale]/customers/[id]">) {
  const { locale, id } = await params;
  if (!isLocale(locale) || !/^[1-9]\d*$/.test(id) || Number(id) > 2_147_483_647) notFound();
  setRequestLocale(locale);
  return (
    <Main>
      <CustomerView id={Number(id)} />
    </Main>
  );
}
