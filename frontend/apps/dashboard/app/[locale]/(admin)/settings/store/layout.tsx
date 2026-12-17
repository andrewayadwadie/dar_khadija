import { isLocale } from "@dar-khadija/i18n";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { Page } from "@/components/Page";
import { SettingsAccess } from "./read-only";
import { StoreTabs } from "./StoreTabs";

export default async function StoreLayout({
  params,
  children,
}: LayoutProps<"/[locale]/settings/store">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);
  const t = await getTranslations({ locale, namespace: "dashboard.store" });

  return (
    <Page title={t("title")} lead={t("lead")}>
      <StoreTabs />
      <SettingsAccess>{children}</SettingsAccess>
    </Page>
  );
}
