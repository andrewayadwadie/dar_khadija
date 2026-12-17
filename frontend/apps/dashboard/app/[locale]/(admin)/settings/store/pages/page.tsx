import { isLocale } from "@dar-khadija/i18n";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { Card } from "@/components/Card";
import { titled } from "@/lib/metadata";

export const generateMetadata = titled((t) => `${t.store.tabs.pages} | ${t.store.title}`);

export default async function PagesPage({ params }: PageProps<"/[locale]/settings/store/pages">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);
  const t = await getTranslations({ locale, namespace: "dashboard.store.pages" });

  return (
    <Card title={t("chooseTitle")} className="max-lg:hidden">
      <p className="text-label font-normal text-ink-muted">{t("chooseLead")}</p>
    </Card>
  );
}
