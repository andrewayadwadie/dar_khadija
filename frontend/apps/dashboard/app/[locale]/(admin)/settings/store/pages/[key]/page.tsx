import { isLocale } from "@dar-khadija/i18n";
import { setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { titled } from "@/lib/metadata";
import { isPageKey } from "../pages";
import { PageEditor } from "./PageEditor";

type Props = PageProps<"/[locale]/settings/store/pages/[key]">;

export async function generateMetadata({ params }: Props) {
  const { key } = await params;
  if (!isPageKey(key)) return {};
  return titled((t) => `${t.store.pages.names[key]} | ${t.store.title}`)({ params });
}

export default async function EditPage({ params }: Props) {
  const { locale, key } = await params;
  if (!isLocale(locale) || !isPageKey(key)) notFound();
  setRequestLocale(locale);

  return <PageEditor key={key} page={key} />;
}
