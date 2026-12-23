import { isLocale } from "@dar-khadija/i18n";
import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { ProfileSections } from "@/components/account/ProfileSections";

type Props = PageProps<"/[locale]/account">;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const t = await getTranslations({ locale, namespace: "storefront.account.profile" });
  return { title: t("title"), robots: { index: false, follow: true } };
}

export default async function ProfilePage({ params }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);
  const t = await getTranslations({ locale, namespace: "storefront.account.profile" });

  return (
    <div className="grid w-full max-w-narrow content-start gap-6">
      <h1 className="font-display text-heading-1 text-ink-heading">{t("title")}</h1>
      <ProfileSections locale={locale} />
    </div>
  );
}
