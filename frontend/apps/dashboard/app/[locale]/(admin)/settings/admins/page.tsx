import { isLocale } from "@dar-khadija/i18n";
import { setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { Main } from "@/components/Page";
import { titled } from "@/lib/metadata";
import { Admins } from "./Admins";

export const generateMetadata = titled((t) => t.admins.title);

export default async function AdminsPage({ params }: PageProps<"/[locale]/settings/admins">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);

  return (
    <Main>
      <Admins />
    </Main>
  );
}
