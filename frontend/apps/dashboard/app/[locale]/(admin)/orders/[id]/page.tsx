import { isLocale } from "@dar-khadija/i18n";
import { setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { Main } from "@/components/Page";
import { titled } from "@/lib/metadata";
import { OrderView } from "./OrderView";

export const generateMetadata = titled((t) => t.orders.order);

export default async function OrderPage({ params }: PageProps<"/[locale]/orders/[id]">) {
  const { locale, id } = await params;
  if (!isLocale(locale) || !/^[1-9]\d*$/.test(id) || Number(id) > 2_147_483_647) notFound();
  setRequestLocale(locale);
  return (
    <Main>
      <OrderView id={Number(id)} />
    </Main>
  );
}
