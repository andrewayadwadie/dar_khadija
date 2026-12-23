import { isLocale } from "@dar-khadija/i18n";
import { setRequestLocale } from "next-intl/server";
import { notFound, redirect } from "next/navigation";
import { PrintedOrder } from "./PrintedOrder";
import "./print.css";

export default async function PrintPage({
  params,
}: PageProps<"/[locale]/print/orders/[id]/[kind]">) {
  const { locale, id, kind } = await params;
  if (
    !isLocale(locale) ||
    !/^[1-9]\d*$/.test(id) ||
    Number(id) > 2_147_483_647 ||
    (kind !== "invoice" && kind !== "slip")
  )
    notFound();
  if (locale !== "ar") redirect(`/ar/print/orders/${id}/${kind}`);
  setRequestLocale("ar");
  return <PrintedOrder id={Number(id)} kind={kind} />;
}
