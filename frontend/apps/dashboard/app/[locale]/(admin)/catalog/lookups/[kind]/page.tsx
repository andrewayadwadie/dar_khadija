import { isLocale } from "@dar-khadija/i18n";
import { getMessages, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { Main } from "@/components/Page";
import { isKind } from "../lookup-form";
import { Lookups } from "../Lookups";

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/catalog/lookups/[kind]">): Promise<Metadata> {
  const { locale, kind } = await params;
  if (!isLocale(locale) || !isKind(kind)) return {};
  const { lookups } = (await getMessages({ locale })).dashboard.catalog;
  return { title: `${lookups.kinds[kind].tab} · ${lookups.title}` };
}

export default async function LookupKindPage({
  params,
}: PageProps<"/[locale]/catalog/lookups/[kind]">) {
  const { locale, kind } = await params;
  if (!isLocale(locale) || !isKind(kind)) notFound();
  setRequestLocale(locale);

  return (
    <Main>
      <Lookups kind={kind} />
    </Main>
  );
}
