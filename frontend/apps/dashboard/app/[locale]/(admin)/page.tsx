import { isLocale } from "@dar-khadija/i18n";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { Card } from "@/components/Card";
import { Page } from "@/components/Page";
import { BrandEmailWarning } from "./BrandEmailWarning";

/** Placeholder until the dashboard overview is built. */
export default async function OverviewPage({ params }: PageProps<"/[locale]">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);
  const t = await getTranslations({ locale, namespace: "dashboard" });

  return (
    <Page title={t("nav.overview")}>
      <BrandEmailWarning />
      <Card title={t("overview.title")}>
        <p className="text-ink-muted">{t("overview.lead")}</p>
      </Card>
    </Page>
  );
}
