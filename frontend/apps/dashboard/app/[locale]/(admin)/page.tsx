import { isLocale } from "@dar-khadija/i18n";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { Page } from "@/components/Page";

/** Placeholder until the dashboard overview is built. */
export default async function OverviewPage({ params }: PageProps<"/[locale]">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);
  const t = await getTranslations({ locale, namespace: "dashboard" });

  return (
    <Page locale={locale} title={t("nav.overview")}>
      <section className="rounded-md border border-line bg-surface-raised p-5">
        <h2 className="font-display text-heading-3 text-ink-heading">{t("overview.title")}</h2>
        <p className="mt-2 text-ink-muted">{t("overview.lead")}</p>
      </section>
    </Page>
  );
}
